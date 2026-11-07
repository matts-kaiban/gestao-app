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

vi.mock("@/lib/supabase/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/supabase/server")>();
  return { ...actual, requireUser: vi.fn(actual.requireUser) };
});

import { POST } from "@/app/api/ai/breakdown/route";
import { createInboxItem } from "@/lib/data/inbox";
import { createProjectFromStructure } from "@/lib/data/projects";
import { requireUser } from "@/lib/supabase/server";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

const LIMIT_MESSAGE =
  "A IA gratuita atingiu o limite agora. O item continua na caixa de entrada.";

function breakdownRequest(body: unknown): Request {
  return new Request("http://localhost/api/ai/breakdown", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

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

describe("POST /api/ai/breakdown sem sessão", () => {
  it("responde 401", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_teste");
    const response = await POST(
      breakdownRequest({ inboxItemId: randomUUID(), answers: {} }),
    );
    expect(response.status).toBe(401);
  });
});

describe.skipIf(!hasTestEnv)("POST /api/ai/breakdown", () => {
  let client: TestClient;
  let userId: string;

  beforeAll(async () => {
    ({ client, userId } = await createTestUser());
    await createProjectFromStructure(
      client,
      {
        name: "Site da Padaria",
        stages: [
          {
            name: "Descoberta",
            tasks: [{ title: "Briefing com a padaria", weight: 2 }],
          },
        ],
      },
      "user",
    );
    const blocked = await createProjectFromStructure(
      client,
      {
        name: "Site sigiloso",
        stages: [{ name: "Segredo", tasks: [{ title: "Segredo", weight: 1 }] }],
      },
      "user",
    );
    const { error } = await client
      .from("projects")
      .update({ ai_disabled: true })
      .eq("id", blocked);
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

  async function projectCount(): Promise<number> {
    const { count, error } = await client
      .from("projects")
      .select("id", { count: "exact", head: true });
    if (error) throw error;
    return count ?? 0;
  }

  it("devolve a quebra da fixture, grava a sugestão e não cria projeto", async () => {
    vi.stubEnv("AI_MOCK", "1");
    const item = await createInboxItem(
      client,
      "criar um novo site para a Alfamarine",
    );
    const before = await projectCount();

    const response = await POST(
      breakdownRequest({
        inboxItemId: item.id,
        answers: { "É freela ou projeto seu?": "Freela" },
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      suggestionId: string;
      result: { name: string; stages: { name: string }[] };
    };
    expect(body.result.name).toBe("Novo site da Alfamarine");
    expect(body.result.stages).toHaveLength(5);

    const { data: row, error } = await client
      .from("ai_suggestions")
      .select(
        "kind, provider, inbox_item_id, input_json, output_json, final_json",
      )
      .eq("id", body.suggestionId)
      .single();
    if (error) throw error;
    expect(row).toMatchObject({
      kind: "breakdown",
      provider: "mock",
      inbox_item_id: item.id,
      final_json: null,
    });
    expect(row.output_json).toEqual(body.result);
    const input = JSON.stringify(row.input_json);
    expect(input).toContain("Freela");
    expect(input).toContain("Site da Padaria");
    expect(input).not.toContain("Site sigiloso");

    // IA10: nada criado, o item continua novo.
    expect(await projectCount()).toBe(before);
    const { data: still } = await client
      .from("inbox_items")
      .select("status")
      .eq("id", item.id)
      .single();
    expect(still?.status).toBe("new");
  });

  it("com previous pede outra versão (regenerate): manda a versão anterior e grava a nova sugestão", async () => {
    vi.stubEnv("AI_MOCK", "1");
    const item = await createInboxItem(client, "site novo para a Marina Azul");
    const previous = {
      name: "Site da Marina Azul (editado)",
      stages: [
        {
          name: "Etapa que eu renomeei",
          estWeeks: null,
          tasks: [{ title: "Tarefa que eu escrevi", weight: 2 }],
        },
      ],
    };

    const response = await POST(
      breakdownRequest({ inboxItemId: item.id, answers: {}, previous }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      suggestionId: string;
      result: { name: string; stages: { name: string }[] };
    };
    // tests/fixtures/ai/regenerate.json: 4 etapas.
    expect(body.result.stages.map((s) => s.name)).toEqual([
      "Planejamento",
      "Identidade e layout",
      "Construção",
      "Publicação",
    ]);

    const { data: row, error } = await client
      .from("ai_suggestions")
      .select("kind, inbox_item_id, input_json, output_json")
      .eq("id", body.suggestionId)
      .single();
    if (error) throw error;
    expect(row).toMatchObject({ kind: "regenerate", inbox_item_id: item.id });
    expect(row.output_json).toEqual(body.result);
    const input = JSON.stringify(row.input_json);
    expect(input).toContain("Etapa que eu renomeei");
    expect(input).toContain("Tarefa que eu escrevi");
    expect(input).toContain("Marina Azul");
  });

  it("previous inválido responde 400", async () => {
    vi.stubEnv("AI_MOCK", "1");
    const id = randomUUID();
    for (const previous of [
      "texto",
      { name: "x" },
      {
        name: "x",
        stages: [{ name: "y", tasks: [{ title: "z", weight: 9 }] }],
      },
    ]) {
      const response = await POST(
        breakdownRequest({ inboxItemId: id, answers: {}, previous }),
      );
      expect(response.status).toBe(400);
    }
  });

  it("com a IA indisponível responde 503, loga uma linha sem o texto e mantém o item", async () => {
    stubNoProviders();
    const item = await createInboxItem(client, "organizar a festa da firma");

    const response = await POST(
      breakdownRequest({ inboxItemId: item.id, answers: {} }),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: LIMIT_MESSAGE });

    const logged = vi.mocked(console.warn).mock.calls.map((c) => c.join(" "));
    expect(logged).toContainEqual(
      expect.stringMatching(
        /^\[ia\] breakdown indisponível: nenhum provedor configurado/,
      ),
    );
    expect(logged.join("\n")).not.toContain("festa da firma");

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
    const id = randomUUID();
    const bodies = [
      "{",
      {},
      { inboxItemId: "não-é-uuid", answers: {} },
      { inboxItemId: id },
      { inboxItemId: id, answers: { a: "1", b: "2", c: "3", d: "4" } },
      { inboxItemId: id, answers: { a: "x".repeat(201) } },
      { inboxItemId: id, answers: {}, categoryId: "não-é-uuid" },
    ];
    for (const body of bodies) {
      const response = await POST(breakdownRequest(body));
      expect(response.status).toBe(400);
    }
  });

  it("item inexistente ou já processado responde 404", async () => {
    vi.stubEnv("AI_MOCK", "1");
    const missing = await POST(
      breakdownRequest({ inboxItemId: randomUUID(), answers: {} }),
    );
    expect(missing.status).toBe(404);

    const item = await createInboxItem(client, "item já processado");
    const { error } = await client
      .from("inbox_items")
      .update({ status: "processed" })
      .eq("id", item.id);
    if (error) throw error;
    const processed = await POST(
      breakdownRequest({ inboxItemId: item.id, answers: {} }),
    );
    expect(processed.status).toBe(404);
  });
});
