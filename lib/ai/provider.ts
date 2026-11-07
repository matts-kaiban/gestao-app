// Somente servidor: lê as chaves de IA do ambiente. Nunca importar no navegador.
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import {
  APICallError,
  generateText,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
  RetryError,
  type LanguageModel,
} from "ai";
import type { ZodType } from "zod";
import { safeErrorDetail } from "./redact";
import type { AiRoute } from "./schemas";

export type { AiRoute } from "./schemas";

export type ProviderName = "google" | "groq";

/** Opções de chamada próprias de um provedor (repassadas ao `generateText`). */
export type ProviderCallOptions = Pick<
  Parameters<typeof generateText>[0],
  "reasoning" | "providerOptions"
>;

/** Um provedor pronto para uso, na ordem de preferência. */
export type ProviderCandidate = {
  name: ProviderName;
  modelId: string;
  model: LanguageModel;
  callOptions?: ProviderCallOptions;
};

/**
 * Gemini: pensamento mínimo. Sem isso o Gemini 3.x pensa no nível padrão e o
 * `classify` levou 40,6 s (865 tokens de raciocínio para 91 de resposta),
 * estourando o timeout. Com "minimal": ~12 s no classify e ~16 s na breakdown
 * (medido em 07/11/2026, gemini-3.6-flash, nível gratuito). O AI SDK traduz o
 * nível para cada família (thinkingLevel no 3.x, thinkingBudget no 2.5, o menor
 * nível aceito nos modelos Pro).
 */
export const GOOGLE_CALL_OPTIONS: ProviderCallOptions = { reasoning: "minimal" };

/**
 * Groq: `json_schema` sem `strict`. O modo strict exige que TODO campo esteja em
 * `required` (o Groq respondia 400: "The following properties must be listed in
 * `required`: categoryId, projectId"). Nossos opcionais ficam fora do required
 * (mesmo esquema do Gemini) e a validação de verdade é o `zod` no servidor, com
 * uma nova tentativa se a resposta não passar.
 */
export const GROQ_CALL_OPTIONS: ProviderCallOptions = {
  providerOptions: { groq: { strictJsonSchema: false } },
};

export type GenerateArgs<T> = {
  route: AiRoute;
  schema: ZodType<T>;
  system: string;
  prompt: string;
};

export type GenerateResult<T> = {
  data: T;
  provider: ProviderName | "mock";
  model: string;
  usage: { input: number; output: number };
};

/** Pontos de injeção para testes. Em produção, tudo vem do ambiente. */
export type GenerateOptions = {
  providers?: ProviderCandidate[];
  timeoutMs?: number;
  /** Tempo total para todas as tentativas (padrão `AI_TOTAL_BUDGET_MS`). */
  budgetMs?: number;
};

/** Uma tentativa que não deu certo (sem prompt nem chave: pode ir para o log). */
export type AiFailure = {
  provider: ProviderName;
  model: string;
  reason: FailureReason;
  status?: number;
};

/** Resumo de uma linha das falhas, para o log do servidor. */
export function summarizeFailures(failures: AiFailure[]): string {
  if (failures.length === 0)
    return "nenhum provedor configurado (chave ou modelo ausente)";
  return failures
    .map(
      (f) =>
        `${f.provider}/${f.model}=${f.reason}` +
        (f.status ? ` (HTTP ${f.status})` : ""),
    )
    .join("; ");
}

/** Os dois provedores gratuitos falharam, atingiram o limite ou não existem. */
export class AiUnavailableError extends Error {
  constructor(readonly failures: AiFailure[]) {
    super(`IA indisponível: ${summarizeFailures(failures)}`);
    this.name = "AiUnavailableError";
  }

  /** Linha para o log: provedor, modelo, motivo e status HTTP. */
  get summary(): string {
    return summarizeFailures(this.failures);
  }
}

/** Resposta 503 das rotas de IA quando `AiUnavailableError` acontece. */
export const AI_UNAVAILABLE_MESSAGE =
  "A IA gratuita atingiu o limite agora. O item continua na caixa de entrada.";

/** Resposta 503 das rotas de IA no meio do projeto (split-task, stage-tasks). */
export const AI_UNAVAILABLE_RETRY_MESSAGE =
  "A IA gratuita atingiu o limite agora. Tente de novo em alguns minutos.";

/** Tempo máximo de cada chamada a um provedor. */
export const AI_TIMEOUT_MS = 30_000;

/**
 * Tempo máximo somando todas as tentativas (Gemini, nova tentativa e Groq).
 * Sem ele o pior caso era 4 × 30 s = 120 s. As rotas de IA declaram
 * `maxDuration = 60`; 50 s deixam folga para o Supabase antes e depois.
 * Quando o Gemini estoura os 30 s, o Groq ainda tem 20 s (ele responde em ~2 s).
 */
export const AI_TOTAL_BUDGET_MS = 50_000;

/** Com menos que isso no orçamento, nem tenta: a chamada não teria como responder. */
const MIN_CALL_MS = 1_000;

/** Tentativas por provedor quando a resposta não passa no esquema. */
const SCHEMA_ATTEMPTS = 2;

export type FailureReason =
  | "rate-limit"
  | "server-error"
  | "timeout"
  | "invalid-output"
  | "client-error"
  | "unknown";

/** `AI_MOCK` pedido (1 ou true), sem olhar o ambiente de execução. */
function isAiMockRequested(env: Record<string, string | undefined>): boolean {
  const value = env.AI_MOCK?.trim().toLowerCase();
  return value === "1" || value === "true";
}

/**
 * `AI_MOCK=1` (ou `true`) liga as fixtures, exceto em produção: lá ele é
 * ignorado, para nunca servir resposta fixa a usuários reais.
 */
export function isAiMockEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return isAiMockRequested(env) && env.NODE_ENV !== "production";
}

function envValue(
  env: Record<string, string | undefined>,
  key: string,
): string | null {
  const value = env[key]?.trim();
  return value ? value : null;
}

/**
 * Provedores configurados, em ordem: Gemini (principal) e Groq (reserva).
 * Sem chave ou sem modelo, o provedor fica de fora (nunca quebra na importação).
 */
export function resolveProviders(
  env: Record<string, string | undefined> = process.env,
  /** Só para testes: `fetch` falso para ver o pedido montado pelo SDK. */
  inject: { fetch?: typeof fetch } = {},
): ProviderCandidate[] {
  const providers: ProviderCandidate[] = [];

  const googleKey = envValue(env, "GOOGLE_GENERATIVE_AI_API_KEY");
  const googleModel = envValue(env, "GEMINI_MODEL");
  if (googleKey && googleModel) {
    const google = createGoogleGenerativeAI({
      apiKey: googleKey,
      fetch: inject.fetch,
    });
    providers.push({
      name: "google",
      modelId: googleModel,
      model: google(googleModel),
      callOptions: GOOGLE_CALL_OPTIONS,
    });
  }

  const groqKey = envValue(env, "GROQ_API_KEY");
  const groqModel = envValue(env, "GROQ_MODEL");
  if (groqKey && groqModel) {
    const groq = createGroq({ apiKey: groqKey, fetch: inject.fetch });
    providers.push({
      name: "groq",
      modelId: groqModel,
      model: groq(groqModel),
      callOptions: GROQ_CALL_OPTIONS,
    });
  }

  return providers;
}

class AiTimeoutError extends Error {
  constructor() {
    super("Tempo esgotado esperando a IA");
    this.name = "AiTimeoutError";
  }
}

/** Uma chamada a um provedor, com tempo máximo garantido. */
async function callOnce<T>(
  candidate: ProviderCandidate,
  args: GenerateArgs<T>,
  timeoutMs: number,
) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new AiTimeoutError();
      controller.abort(error);
      reject(error);
    }, timeoutMs);
  });
  try {
    const result = await Promise.race([
      generateText({
        ...candidate.callOptions,
        model: candidate.model,
        instructions: args.system,
        prompt: args.prompt,
        output: Output.object({ schema: args.schema }),
        // A reserva entre provedores é feita aqui; repetir 429 só gasta cota.
        maxRetries: 0,
        abortSignal: controller.signal,
      }),
      timeout,
    ]);
    return {
      data: result.output as T,
      usage: {
        input: result.usage.inputTokens ?? 0,
        output: result.usage.outputTokens ?? 0,
      },
    };
  } catch (error) {
    if (controller.signal.aborted) throw new AiTimeoutError();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function unwrap(error: unknown): unknown {
  return RetryError.isInstance(error) ? error.lastError : error;
}

function statusOf(raw: unknown): number | undefined {
  const error = unwrap(raw);
  return APICallError.isInstance(error) ? error.statusCode : undefined;
}

function classifyFailure(raw: unknown): FailureReason {
  const error = unwrap(raw);
  if (error instanceof AiTimeoutError) return "timeout";
  if (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  )
    return "timeout";
  if (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error)
  )
    return "invalid-output";
  if (APICallError.isInstance(error)) {
    const status = error.statusCode;
    if (status === 429) return "rate-limit";
    if (status !== undefined && status >= 500) return "server-error";
    if (status !== undefined && status >= 400) return "client-error";
  }
  return "unknown";
}

/** `error.message` do corpo JSON de erro do provedor (Gemini e Groq usam esse formato). */
function bodyMessage(responseBody: string | undefined): string | undefined {
  if (!responseBody) return undefined;
  try {
    const body: unknown = JSON.parse(responseBody);
    const error = (body as { error?: unknown } | null)?.error;
    const message =
      typeof error === "string"
        ? error
        : (error as { message?: unknown } | null)?.message;
    return typeof message === "string" ? message : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Mensagem curta do erro do provedor para o log, já sem o prompt, sem a saída
 * do modelo e sem segredos (ver `safeErrorDetail`). Em 4xx/5xx usa a mensagem
 * do corpo da resposta, que é o que explica a recusa (ex.: esquema inválido).
 */
export function describeProviderError(
  raw: unknown,
  sent: string[] = [],
): string {
  const error = unwrap(raw);
  if (!(error instanceof Error)) return safeErrorDetail(String(error), sent);
  const fromBody = APICallError.isInstance(error)
    ? bodyMessage(error.responseBody)
    : undefined;
  const cause =
    error.cause instanceof Error && error.cause.message !== error.message
      ? ` ${error.cause.message}`
      : "";
  return safeErrorDetail(fromBody ?? `${error.message}${cause}`, sent);
}

/** Log sem conteúdo do usuário (privacidade): provedor, modelo, motivo e erro redigido. */
function logFailure<T>(
  candidate: ProviderCandidate,
  args: GenerateArgs<T>,
  reason: FailureReason,
  raw: unknown,
) {
  const error = unwrap(raw);
  const status = statusOf(error);
  const detail = describeProviderError(error, [args.prompt, args.system]);
  console.warn(
    `[ia] ${candidate.name}/${candidate.modelId} falhou em ${args.route}: ${reason}` +
      (status ? ` (HTTP ${status})` : "") +
      (error instanceof Error ? ` [${error.name}]` : "") +
      (detail ? ` — ${detail}` : ""),
  );
}

async function readFixture<T>(
  args: GenerateArgs<T>,
): Promise<GenerateResult<T>> {
  const file = path.join(
    /* turbopackIgnore: true */ process.cwd(),
    "tests",
    "fixtures",
    "ai",
    `${args.route}.json`,
  );
  const raw: unknown = JSON.parse(await readFile(file, "utf8"));
  const parsed = args.schema.safeParse(raw);
  if (!parsed.success)
    throw new Error(
      `Fixture de IA inválida: tests/fixtures/ai/${args.route}.json`,
    );
  return {
    data: parsed.data,
    provider: "mock",
    model: "fixture",
    usage: { input: 0, output: 0 },
  };
}

/**
 * Gera uma saída estruturada e validada com o esquema `zod`.
 *
 * 1. Tenta o Gemini; se a resposta não passar no esquema, tenta mais uma vez.
 * 2. Em 429, 5xx, timeout (ou esquema inválido de novo), cai para o Groq.
 *    Outros erros (ex.: 400) também caem para o Groq, com log.
 * 3. Se nenhum responder, lança `AiUnavailableError`.
 * 4. Com `AI_MOCK=1`, devolve `tests/fixtures/ai/<rota>.json` (nunca em produção).
 *
 * Cada chamada tem até `AI_TIMEOUT_MS`, e todas juntas até `AI_TOTAL_BUDGET_MS`.
 * Cada falha vai para o log com uma mensagem curta do provedor, sem prompt e
 * sem chaves (`describeProviderError`).
 */
export async function generateStructured<T>(
  args: GenerateArgs<T>,
  options: GenerateOptions = {},
): Promise<GenerateResult<T>> {
  if (isAiMockEnabled()) return readFixture(args);
  if (isAiMockRequested(process.env))
    console.warn(
      "[ia] AI_MOCK ignorado em produção; usando os provedores reais",
    );

  const providers = options.providers ?? resolveProviders();
  const timeoutMs = options.timeoutMs ?? AI_TIMEOUT_MS;
  const deadline = Date.now() + (options.budgetMs ?? AI_TOTAL_BUDGET_MS);
  const failures: AiFailure[] = [];

  if (providers.length === 0)
    console.warn("[ia] nenhum provedor configurado (chave ou modelo ausente)");

  for (const candidate of providers) {
    for (let attempt = 1; attempt <= SCHEMA_ATTEMPTS; attempt++) {
      // Cada chamada usa o menor entre o timeout dela e o que resta do orçamento.
      const remaining = deadline - Date.now();
      if (remaining < MIN_CALL_MS) {
        console.warn(
          `[ia] ${candidate.name}/${candidate.modelId} pulado em ${args.route}: orçamento de tempo esgotado`,
        );
        failures.push({
          provider: candidate.name,
          model: candidate.modelId,
          reason: "timeout",
        });
        break;
      }
      try {
        const { data, usage } = await callOnce(
          candidate,
          args,
          Math.min(timeoutMs, remaining),
        );
        return {
          data,
          provider: candidate.name,
          model: candidate.modelId,
          usage,
        };
      } catch (error) {
        const reason = classifyFailure(error);
        logFailure(candidate, args, reason, error);
        if (reason === "invalid-output" && attempt < SCHEMA_ATTEMPTS) continue;
        const status = statusOf(error);
        failures.push({
          provider: candidate.name,
          model: candidate.modelId,
          reason,
          ...(status ? { status } : {}),
        });
        break;
      }
    }
  }

  throw new AiUnavailableError(failures);
}
