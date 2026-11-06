import { readFileSync } from "node:fs";
import path from "node:path";
import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z, type ZodType } from "zod";
import {
  AiUnavailableError,
  generateStructured,
  isAiMockEnabled,
  resolveProviders,
  type ProviderCandidate,
} from "@/lib/ai/provider";
import {
  AI_ROUTES,
  breakdownSchema,
  classifySchema,
  routeSchemas,
  type AiRoute,
} from "@/lib/ai/schemas";

const schema = z.object({ title: z.string(), weight: z.literal([1, 2, 3]) });
const VALID = JSON.stringify({ title: "Pagar boleto", weight: 1 });
const ARGS = {
  route: "classify" as const,
  schema,
  system: "Você é um assistente.",
  prompt: "Classifique: pagar boleto",
};

type Step = string | Error | "hang";

function apiError(statusCode: number): APICallError {
  return new APICallError({
    message: `HTTP ${statusCode}`,
    url: "https://exemplo.invalid/v1",
    requestBodyValues: {},
    statusCode,
    isRetryable: statusCode === 429 || statusCode >= 500,
  });
}

/** Modelo falso que responde cada chamada com o próximo passo da lista. */
function fakeModel(steps: Step[]) {
  let call = 0;
  const model = new MockLanguageModelV4({
    doGenerate: async ({ abortSignal }) => {
      const step = steps[Math.min(call++, steps.length - 1)];
      if (step === "hang") {
        return new Promise((_, reject) => {
          abortSignal?.addEventListener("abort", () =>
            reject(abortSignal.reason),
          );
        });
      }
      if (step instanceof Error) throw step;
      return {
        content: [{ type: "text", text: step }],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: {
            total: 11,
            noCache: 11,
            cacheRead: undefined,
            cacheWrite: undefined,
          },
          outputTokens: { total: 7, text: 7, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
  return { model, calls: () => call };
}

function candidates(google: Step[], groq: Step[]) {
  const g = fakeModel(google);
  const q = fakeModel(groq);
  const providers: ProviderCandidate[] = [
    { name: "google", modelId: "gemini-teste", model: g.model },
    { name: "groq", modelId: "groq-teste", model: q.model },
  ];
  return { providers, google: g, groq: q };
}

beforeEach(() => {
  vi.stubEnv("AI_MOCK", "");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("generateStructured", () => {
  it("JSON inválido e depois válido no Google devolve o válido com provider google", async () => {
    const c = candidates(["{isso não é json", VALID], [VALID]);
    const result = await generateStructured(ARGS, { providers: c.providers });
    expect(result).toEqual({
      data: { title: "Pagar boleto", weight: 1 },
      provider: "google",
      model: "gemini-teste",
      usage: { input: 11, output: 7 },
    });
    expect(c.google.calls()).toBe(2);
    expect(c.groq.calls()).toBe(0);
  });

  it("resposta fora do esquema também conta como inválida e tenta de novo", async () => {
    const wrong = JSON.stringify({ title: "Pagar boleto", weight: 4 });
    const c = candidates([wrong, VALID], [VALID]);
    const result = await generateStructured(ARGS, { providers: c.providers });
    expect(result.provider).toBe("google");
    expect(c.google.calls()).toBe(2);
  });

  it("Google 429 e Groq ok devolve provider groq, sem repetir o Google", async () => {
    const c = candidates([apiError(429)], [VALID]);
    const result = await generateStructured(ARGS, { providers: c.providers });
    expect(result.provider).toBe("groq");
    expect(result.model).toBe("groq-teste");
    expect(c.google.calls()).toBe(1);
    expect(c.groq.calls()).toBe(1);
  });

  it("os dois com 429 lançam AiUnavailableError", async () => {
    const c = candidates([apiError(429)], [apiError(429)]);
    await expect(
      generateStructured(ARGS, { providers: c.providers }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it("Google 5xx cai para o Groq", async () => {
    const c = candidates([apiError(503)], [VALID]);
    const result = await generateStructured(ARGS, { providers: c.providers });
    expect(result.provider).toBe("groq");
  });

  it("timeout no Google cai para o Groq", async () => {
    const c = candidates(["hang"], [VALID]);
    const result = await generateStructured(ARGS, {
      providers: c.providers,
      timeoutMs: 20,
    });
    expect(result.provider).toBe("groq");
    expect(c.google.calls()).toBe(1);
  });

  it("esquema inválido duas vezes no Google cai para o Groq", async () => {
    const c = candidates(["nada", "de novo nada"], [VALID]);
    const result = await generateStructured(ARGS, { providers: c.providers });
    expect(result.provider).toBe("groq");
    expect(c.google.calls()).toBe(2);
  });

  it("outro 4xx (400) também cai para o Groq, mas registra no log", async () => {
    const c = candidates([apiError(400)], [VALID]);
    const result = await generateStructured(ARGS, { providers: c.providers });
    expect(result.provider).toBe("groq");
    expect(console.warn).toHaveBeenCalled();
  });

  it("sem nenhum provedor configurado lança AiUnavailableError", async () => {
    await expect(
      generateStructured(ARGS, { providers: [] }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it("o log não inclui o texto do prompt (privacidade)", async () => {
    const c = candidates([apiError(400)], [apiError(429)]);
    await generateStructured(ARGS, { providers: c.providers }).catch(() => {});
    const logged = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(logged).not.toContain("pagar boleto");
  });
});

describe("AiUnavailableError", () => {
  it("resume provedor, modelo, motivo e status, sem o prompt", async () => {
    const c = candidates([apiError(429)], [apiError(400)]);
    const error = await generateStructured(ARGS, {
      providers: c.providers,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiUnavailableError);
    const summary = (error as AiUnavailableError).summary;
    expect(summary).toBe(
      "google/gemini-teste=rate-limit (HTTP 429); groq/groq-teste=client-error (HTTP 400)",
    );
    expect(summary).not.toContain("pagar boleto");
  });

  it("sem provedores, o resumo diz que nada está configurado", async () => {
    const error = await generateStructured(ARGS, { providers: [] }).catch(
      (e: unknown) => e,
    );
    expect((error as AiUnavailableError).summary).toMatch(
      /nenhum provedor configurado/,
    );
  });
});

/** Modelo falso que guarda o `responseFormat` (JSON Schema) enviado pelo SDK. */
function capturingModel(text: string) {
  const formats: unknown[] = [];
  const model = new MockLanguageModelV4({
    doGenerate: async (options) => {
      formats.push(options.responseFormat);
      return {
        content: [{ type: "text", text }],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: {
            total: 1,
            noCache: 1,
            cacheRead: undefined,
            cacheWrite: undefined,
          },
          outputTokens: { total: 1, text: 1, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
  return { model, formats };
}

// Palavras-chave do JSON Schema aceitas pela saída estruturada do Gemini
// (aistudio.google.com/docs/structured-output, conferido em 06/11/2026).
// `$schema` é posto pelo próprio AI SDK na raiz.
const GEMINI_KEYWORDS = new Set([
  "$schema",
  "type",
  "title",
  "description",
  "properties",
  "required",
  "additionalProperties",
  "items",
  "minItems",
  "maxItems",
  "enum",
  "minimum",
  "maximum",
  "format",
]);

function unsupportedKeywords(node: unknown, at = "#"): string[] {
  if (typeof node !== "object" || node === null) return [];
  const found: string[] = [];
  for (const [key, value] of Object.entries(node)) {
    if (!GEMINI_KEYWORDS.has(key)) found.push(`${at}/${key}`);
    if (key === "properties")
      for (const [name, child] of Object.entries(value as object))
        found.push(...unsupportedKeywords(child, `${at}/properties/${name}`));
    if (key === "items" || (key === "additionalProperties" && value !== false))
      found.push(...unsupportedKeywords(value, `${at}/${key}`));
  }
  return found;
}

function readFixtureFile(route: AiRoute): unknown {
  return JSON.parse(
    readFileSync(
      path.resolve("tests", "fixtures", "ai", `${route}.json`),
      "utf8",
    ),
  );
}

describe("esquemas reais pelo caminho do AI SDK", () => {
  it.each(AI_ROUTES)(
    "%s: a fixture passa por generateStructured com o modelo injetado",
    async (route) => {
      const schema = routeSchemas[route] as ZodType<unknown>;
      const fixture = readFixtureFile(route);
      const { model } = capturingModel(JSON.stringify(fixture));
      const result = await generateStructured(
        { ...ARGS, route, schema },
        { providers: [{ name: "google", modelId: "gemini-teste", model }] },
      );
      expect(result.provider).toBe("google");
      expect(result.data).toEqual(schema.parse(fixture));
    },
  );

  it.each(AI_ROUTES)(
    "%s: o JSON Schema enviado ao provedor só usa palavras-chave do Gemini",
    async (route) => {
      const schema = routeSchemas[route] as ZodType<unknown>;
      const { model, formats } = capturingModel(
        JSON.stringify(readFixtureFile(route)),
      );
      await generateStructured(
        { ...ARGS, route, schema },
        { providers: [{ name: "google", modelId: "gemini-teste", model }] },
      );
      const format = formats[0] as { type: string; schema: unknown };
      expect(format.type).toBe("json");
      expect(unsupportedKeywords(format.schema)).toEqual([]);
    },
  );

  it("campos opcionais vão fora do required e aceitam null no fio", async () => {
    const { model, formats } = capturingModel(
      JSON.stringify({
        kind: "task",
        title: "Ajustar rodapé",
        weight: 1,
        projectId: null,
        categoryId: null,
        questions: [],
      }),
    );
    const result = await generateStructured(
      { ...ARGS, schema: classifySchema },
      { providers: [{ name: "google", modelId: "gemini-teste", model }] },
    );
    expect(result.data).toEqual({
      kind: "task",
      title: "Ajustar rodapé",
      weight: 1,
      questions: [],
    });
    const wire = (
      formats[0] as {
        schema: {
          required: string[];
          properties: Record<string, { type?: unknown; enum?: unknown }>;
        };
      }
    ).schema;
    expect(wire.required).toEqual(["kind", "title", "weight", "questions"]);
    expect(wire.properties.projectId.type).toEqual(["string", "null"]);
    expect(wire.properties.weight.enum).toEqual([1, 2, 3]);
  });

  it("breakdown: prazo inexistente e estWeeks 0 não passam (validados no servidor)", () => {
    const fixture = readFixtureFile("breakdown") as {
      stages: { estWeeks: number }[];
    };
    expect(
      breakdownSchema.safeParse({ ...fixture, deadline: "2026-02-31" }).success,
    ).toBe(false);
    const zeroWeeks = structuredClone(fixture);
    zeroWeeks.stages[0].estWeeks = 0;
    expect(breakdownSchema.safeParse(zeroWeeks).success).toBe(false);
  });
});

describe("AI_MOCK", () => {
  it("em produção é ignorado (com aviso) e usa os provedores reais", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AI_MOCK", "1");
    const c = candidates([VALID], [VALID]);
    const result = await generateStructured(ARGS, { providers: c.providers });
    expect(result.provider).toBe("google");
    expect(c.google.calls()).toBe(1);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringMatching(/AI_MOCK ignorado em produção/),
    );
  });

  it("fora de produção (development) usa a fixture", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AI_MOCK", "true");
    const c = candidates([VALID], [VALID]);
    const result = await generateStructured(
      { ...ARGS, schema: classifySchema },
      { providers: c.providers },
    );
    expect(result.provider).toBe("mock");
    expect(c.google.calls()).toBe(0);
  });

  it.each(["1", "true"])("AI_MOCK=%s lê a fixture da rota", async (value) => {
    vi.stubEnv("AI_MOCK", value);
    const c = candidates([apiError(500)], [apiError(500)]);
    const result = await generateStructured(
      { ...ARGS, schema: classifySchema },
      { providers: c.providers },
    );
    expect(result.provider).toBe("mock");
    expect(result.data.kind).toBe("project");
    expect(result.data.questions).toHaveLength(5);
    expect(c.google.calls()).toBe(0);
  });

  it("valida a fixture com o esquema pedido", async () => {
    vi.stubEnv("AI_MOCK", "1");
    await expect(
      generateStructured({ ...ARGS, route: "resume-note" }),
    ).rejects.toThrow();
  });

  it("isAiMockEnabled só liga com 1 ou true", () => {
    expect(isAiMockEnabled({ AI_MOCK: "1" })).toBe(true);
    expect(isAiMockEnabled({ AI_MOCK: "TRUE" })).toBe(true);
    expect(isAiMockEnabled({ AI_MOCK: "false" })).toBe(false);
    expect(isAiMockEnabled({})).toBe(false);
    expect(isAiMockEnabled({ AI_MOCK: "1", NODE_ENV: "production" })).toBe(
      false,
    );
    expect(isAiMockEnabled({ AI_MOCK: "1", NODE_ENV: "test" })).toBe(true);
  });
});

describe("resolveProviders", () => {
  it("usa Google e depois Groq quando os dois têm chave e modelo", () => {
    const list = resolveProviders({
      GOOGLE_GENERATIVE_AI_API_KEY: "k1",
      GEMINI_MODEL: "gemini-x",
      GROQ_API_KEY: "k2",
      GROQ_MODEL: "groq-x",
    });
    expect(list.map((p) => [p.name, p.modelId])).toEqual([
      ["google", "gemini-x"],
      ["groq", "groq-x"],
    ]);
  });

  it("pula o provedor sem chave ou sem modelo, sem quebrar", () => {
    expect(
      resolveProviders({
        GOOGLE_GENERATIVE_AI_API_KEY: "k1",
        GEMINI_MODEL: " ",
        GROQ_API_KEY: "k2",
        GROQ_MODEL: "groq-x",
      }).map((p) => p.name),
    ).toEqual(["groq"]);
    expect(resolveProviders({})).toEqual([]);
  });
});
