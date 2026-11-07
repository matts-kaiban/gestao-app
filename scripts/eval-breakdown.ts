/**
 * pnpm eval:breakdown [--mock]
 *
 * Avalia a IA com as 10 ideias de tests/eval/ideas.json: para cada uma roda o
 * `classify` e, se for projeto, a `breakdown`, usando os mesmos prompts e o mesmo
 * `generateStructured` do app. Grava docs/eval/<AAAA-MM-DD>.md com a tabela.
 *
 * - Sem --mock: exige ao menos um provedor configurado (chave + GEMINI_MODEL ou
 *   GROQ_MODEL no .env.local) e chama a IA de verdade (nível gratuito).
 * - Com --mock: usa tests/fixtures/ai (AI_MOCK). Só prova que o script funciona.
 *
 * Nada é gravado no banco: o script não fala com o Supabase.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  buildEvalReport,
  type EvalKind,
  type EvalRow,
} from "../lib/ai/eval-report";
import {
  buildBreakdownPrompt,
  sanitizeBreakdownResult,
} from "../lib/ai/prompts/breakdown";
import {
  buildClassifyPrompt,
  sanitizeClassifyResult,
} from "../lib/ai/prompts/classify";
import {
  AiUnavailableError,
  generateStructured,
  resolveProviders,
} from "../lib/ai/provider";
import { redactSecrets } from "../lib/ai/redact";
import { breakdownSchema, classifySchema } from "../lib/ai/schemas";
import { todayInSaoPaulo } from "../lib/domain/dates";

type Idea = { id: string; text: string; expected: EvalKind; note: string };

/** Pausa entre chamadas para respeitar o limite por minuto do nível gratuito. */
const PAUSE_MS = 4_000;

const root = path.resolve(import.meta.dirname, "..");
const mock = process.argv.includes("--mock");

function loadEnvLocal() {
  const file = path.join(root, ".env.local");
  if (existsSync(file)) process.loadEnvFile(file);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Mensagem do erro sem chaves nem endereços (vai para o console e o relatório). */
function describeError(error: unknown): string {
  const raw =
    error instanceof AiUnavailableError
      ? error.summary
      : error instanceof Error
        ? error.message
        : String(error);
  let text = redactSecrets(raw);
  // Também o valor exato de qualquer variável que pareça segredo.
  for (const [name, value] of Object.entries(process.env)) {
    if (
      value &&
      value.length >= 8 &&
      /KEY|TOKEN|SECRET|PASSWORD|URL/.test(name)
    )
      text = text.split(value).join("[removido]");
  }
  return text;
}

async function evaluate(idea: Idea, today: string): Promise<EvalRow> {
  const row: EvalRow = {
    id: idea.id,
    idea: idea.text,
    expected: idea.expected,
    providers: [],
    errors: [],
  };

  try {
    const classify = buildClassifyPrompt({
      text: idea.text,
      projects: [],
      categories: [],
    });
    const classified = await generateStructured({
      route: "classify",
      schema: classifySchema,
      system: classify.system,
      prompt: classify.prompt,
    });
    row.providers.push(`${classified.provider}/${classified.model}`);
    const result = sanitizeClassifyResult(classified.data, classify.context);
    row.kind = result.kind;

    if (result.kind === "project") {
      if (!mock) await sleep(PAUSE_MS);
      // Sem respostas: a pessoa pulou as perguntas (pior caso para a IA).
      const breakdown = buildBreakdownPrompt({
        text: idea.text,
        answers: {},
        categories: [],
        today,
        learning: { references: [], habits: [] },
      });
      const broken = await generateStructured({
        route: "breakdown",
        schema: breakdownSchema,
        system: breakdown.system,
        prompt: breakdown.prompt,
      });
      row.providers.push(`${broken.provider}/${broken.model}`);
      row.stages = sanitizeBreakdownResult(
        broken.data,
        breakdown.context,
      ).stages;
    }
  } catch (error) {
    row.errors.push(describeError(error));
  }
  return row;
}

async function main() {
  loadEnvLocal();

  if (mock) {
    process.env.AI_MOCK = "1";
    // O app ignora AI_MOCK em produção; a rodada com fixtures precisa dele.
    const env: Record<string, string | undefined> = process.env;
    if (env.NODE_ENV === "production") env.NODE_ENV = "development";
  } else {
    // Rodada real: nunca com fixtures, mesmo que o .env.local ligue o AI_MOCK.
    delete process.env.AI_MOCK;
    if (resolveProviders().length === 0) {
      console.error(
        "Nenhum provedor de IA configurado. Defina GOOGLE_GENERATIVE_AI_API_KEY + GEMINI_MODEL " +
          "(e/ou GROQ_API_KEY + GROQ_MODEL) no .env.local, ou rode com --mock para testar o script.",
      );
      process.exit(1);
    }
  }

  const ideas = JSON.parse(
    readFileSync(path.join(root, "tests", "eval", "ideas.json"), "utf8"),
  ) as Idea[];
  const now = new Date();
  const today = todayInSaoPaulo(now);

  const rows: EvalRow[] = [];
  for (const idea of ideas) {
    if (rows.length > 0 && !mock) await sleep(PAUSE_MS);
    const row = await evaluate(idea, today);
    rows.push(row);
    console.log(
      `${row.id}: esperado ${row.expected}, obtido ${row.kind ?? "—"}` +
        (row.errors.length ? ` (erro: ${row.errors.join("; ")})` : ""),
    );
  }

  const dir = path.join(root, "docs", "eval");
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${today}${mock ? "-mock" : ""}.md`);
  writeFileSync(file, buildEvalReport(rows, { date: today, mock }), "utf8");
  console.log(`Relatório: ${path.relative(root, file)}`);

  if (rows.length > 0 && rows.every((row) => row.errors.length > 0)) {
    console.error(
      "ATENÇÃO: todas as ideias deram erro. O relatório foi gravado, mas não avalia nada (verifique chaves, modelos e limites da IA).",
    );
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(describeError(error));
  process.exit(1);
});
