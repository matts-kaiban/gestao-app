import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  AiUnavailableError,
  generateStructured,
  isAiMockEnabled,
  resolveProviders,
  type ProviderCandidate,
} from "@/lib/ai/provider";
import { classifySchema } from "@/lib/ai/schemas";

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

describe("AI_MOCK", () => {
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
