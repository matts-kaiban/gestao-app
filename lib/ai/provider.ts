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
import type { AiRoute } from "./schemas";

export type { AiRoute } from "./schemas";

export type ProviderName = "google" | "groq";

/** Um provedor pronto para uso, na ordem de preferência. */
export type ProviderCandidate = {
  name: ProviderName;
  modelId: string;
  model: LanguageModel;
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
): ProviderCandidate[] {
  const providers: ProviderCandidate[] = [];

  const googleKey = envValue(env, "GOOGLE_GENERATIVE_AI_API_KEY");
  const googleModel = envValue(env, "GEMINI_MODEL");
  if (googleKey && googleModel) {
    const google = createGoogleGenerativeAI({ apiKey: googleKey });
    providers.push({
      name: "google",
      modelId: googleModel,
      model: google(googleModel),
    });
  }

  const groqKey = envValue(env, "GROQ_API_KEY");
  const groqModel = envValue(env, "GROQ_MODEL");
  if (groqKey && groqModel) {
    const groq = createGroq({ apiKey: groqKey });
    providers.push({
      name: "groq",
      modelId: groqModel,
      model: groq(groqModel),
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

/** Log sem conteúdo do usuário (privacidade): só provedor, modelo e motivo. */
function logFailure(
  candidate: ProviderCandidate,
  route: AiRoute,
  reason: FailureReason,
  raw: unknown,
) {
  const error = unwrap(raw);
  const status = statusOf(error);
  console.warn(
    `[ia] ${candidate.name}/${candidate.modelId} falhou em ${route}: ${reason}` +
      (status ? ` (HTTP ${status})` : "") +
      (error instanceof Error ? ` [${error.name}]` : ""),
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
  const failures: AiFailure[] = [];

  if (providers.length === 0)
    console.warn("[ia] nenhum provedor configurado (chave ou modelo ausente)");

  for (const candidate of providers) {
    for (let attempt = 1; attempt <= SCHEMA_ATTEMPTS; attempt++) {
      try {
        const { data, usage } = await callOnce(candidate, args, timeoutMs);
        return {
          data,
          provider: candidate.name,
          model: candidate.modelId,
          usage,
        };
      } catch (error) {
        const reason = classifyFailure(error);
        logFailure(candidate, args.route, reason, error);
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
