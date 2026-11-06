import { randomUUID } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// Sem cookies de sessão: o requireUser real responde 401 sem ir à rede.
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}));

// O requireUser continua o real (teste do 401); os outros testes trocam a
// implementação para devolver o cliente já autenticado do usuário de teste.
vi.mock("@/lib/supabase/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/supabase/server")>();
  return { ...actual, requireUser: vi.fn(actual.requireUser) };
});

import { POST } from "@/app/api/ai/classify/route";
import { assertProjectAiAllowed } from "@/lib/ai/guard";
import { createInboxItem } from "@/lib/data/inbox";
import { requireUser } from "@/lib/supabase/server";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

const LIMIT_MESSAGE =
  "A IA gratuita atingiu o limite agora. O item continua na caixa de entrada.";

function classifyRequest(body: unknown): Request {
  return new Request("http://localhost/api/ai/classify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** Desliga a IA de verdade: sem mock e sem chaves, nenhum provedor responde. */
function stubNoProviders() {
  vi.stubEnv("AI_MOCK", "");
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");
  vi.stubEnv("GEMINI_MODEL", "");
  vi.stubEnv("GROQ_API_KEY", "");
  vi.stubEnv("GROQ_MODEL", "");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/ai/classify sem sessão", () => {
  it("responde 401", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_teste");
    const response = await POST(classifyRequest({ inboxItemId: randomUUID() }));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Não autenticado" });
  });
});

describe.skipIf(!hasTestEnv)("POST /api/ai/classify", () => {
  let client: TestClient;
  let userId: string;

  beforeAll(async () => {
    ({ client, userId } = await createTestUser());
    const { error } = await client.from("projects").insert([
      { name: "Site da Alfamarine", status: "active", ai_disabled: false },
      { name: "Cliente Sigiloso", status: "active", ai_disabled: true },
    ]);
    if (error) throw error;
  });

  afterAll(async () => {
    await deleteTestUsers();
  });

  beforeEach(() => {
    vi.mocked(requireUser).mockResolvedValue({
      supabase: client,
      user: { id: userId } as User,
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.mocked(requireUser).mockReset();
    vi.restoreAllMocks();
  });

  it("com a fixture de 5 perguntas devolve só 3 e grava a sugestão", async () => {
    vi.stubEnv("AI_MOCK", "1");
    const item = await createInboxItem(
      client,
      "criar um novo site para a Alfamarine",
    );

    const response = await POST(classifyRequest({ inboxItemId: item.id }));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      suggestionId: string;
      result: { kind: string; questions: { id: string }[] };
    };
    expect(body.result.kind).toBe("project");
    expect(body.result.questions.map((q) => q.id)).toEqual([
      "tipo",
      "ponto-de-partida",
      "prazo",
    ]);

    const { data: row, error } = await client
      .from("ai_suggestions")
      .select("kind, provider, model, inbox_item_id, input_json, output_json")
      .eq("id", body.suggestionId)
      .single();
    if (error) throw error;
    expect(row).toMatchObject({
      kind: "classify",
      provider: "mock",
      inbox_item_id: item.id,
    });
    expect(row.output_json).toEqual(body.result);
    // O contexto enviado tem o projeto ativo e nunca o ai_disabled (TRD 5.4).
    const input = JSON.stringify(row.input_json);
    expect(input).toContain("Site da Alfamarine");
    expect(input).not.toContain("Cliente Sigiloso");

    // Nada além da sugestão é gravado (IA10): o item continua novo.
    const { data: still } = await client
      .from("inbox_items")
      .select("status")
      .eq("id", item.id)
      .single();
    expect(still?.status).toBe("new");
  });

  it("com a IA indisponível responde 503 e o item continua com status new", async () => {
    stubNoProviders();
    const item = await createInboxItem(client, "pagar o boleto da luz");

    const response = await POST(classifyRequest({ inboxItemId: item.id }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: LIMIT_MESSAGE });

    // Uma linha no log com o resumo das falhas, sem o texto do usuário.
    const logged = vi.mocked(console.warn).mock.calls.map((c) => c.join(" "));
    expect(logged).toContainEqual(
      expect.stringMatching(
        /^\[ia\] classify indisponível: nenhum provedor configurado/,
      ),
    );
    expect(logged.join("\n")).not.toContain("pagar o boleto da luz");

    const { data: still } = await client
      .from("inbox_items")
      .select("status")
      .eq("id", item.id)
      .single();
    expect(still?.status).toBe("new");
    const { count } = await client
      .from("ai_suggestions")
      .select("id", { count: "exact", head: true })
      .eq("inbox_item_id", item.id);
    expect(count).toBe(0);
  });

  it("corpo inválido responde 400", async () => {
    vi.stubEnv("AI_MOCK", "1");
    for (const body of ["{", { inboxItemId: "não-é-uuid" }, {}]) {
      const response = await POST(classifyRequest(body));
      expect(response.status).toBe(400);
    }
  });

  it("assertProjectAiAllowed: 403 em projeto ai_disabled, 404 se não existe", async () => {
    const { data: rows, error } = await client
      .from("projects")
      .select("id, ai_disabled")
      .order("ai_disabled");
    if (error) throw error;
    const [allowed, blocked] = rows;
    expect(blocked.ai_disabled).toBe(true);

    await expect(
      assertProjectAiAllowed(client, allowed.id),
    ).resolves.toBeUndefined();

    const thrown = await assertProjectAiAllowed(client, blocked.id).catch(
      (e: unknown) => e,
    );
    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(403);
    expect(await (thrown as Response).json()).toEqual({
      error: "Este projeto está marcado para não ser enviado à IA.",
    });

    const missing = await assertProjectAiAllowed(client, randomUUID()).catch(
      (e: unknown) => e,
    );
    expect((missing as Response).status).toBe(404);
  });

  it("item inexistente ou já processado responde 404", async () => {
    vi.stubEnv("AI_MOCK", "1");
    const missing = await POST(classifyRequest({ inboxItemId: randomUUID() }));
    expect(missing.status).toBe(404);

    const item = await createInboxItem(client, "item descartado");
    const { error } = await client
      .from("inbox_items")
      .update({ status: "discarded" })
      .eq("id", item.id);
    if (error) throw error;
    const discarded = await POST(classifyRequest({ inboxItemId: item.id }));
    expect(discarded.status).toBe(404);
  });
});
