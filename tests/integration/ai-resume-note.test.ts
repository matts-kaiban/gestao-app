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

import { POST } from "@/app/api/ai/resume-note/route";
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

function noteRequest(body: unknown): Request {
  return new Request("http://localhost/api/ai/resume-note", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/ai/resume-note sem sessão", () => {
  it("responde 401", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_teste");
    const response = await POST(noteRequest({ projectId: randomUUID() }));
    expect(response.status).toBe(401);
  });
});

describe.skipIf(!hasTestEnv)("POST /api/ai/resume-note", () => {
  let client: TestClient;
  let userId: string;
  let projectId: string;
  let blockedId: string;

  beforeAll(async () => {
    ({ client, userId } = await createTestUser());
    projectId = await createProjectFromStructure(
      client,
      {
        name: "Site da Alfamarine",
        stages: [
          {
            name: "Design",
            tasks: [
              { title: "Wireframe", weight: 2 },
              { title: "Versão mobile", weight: 2 },
            ],
          },
        ],
      },
      "user",
    );
    blockedId = await createProjectFromStructure(
      client,
      {
        name: "Cliente Sigiloso",
        stages: [{ name: "Etapa", tasks: [{ title: "Segredo", weight: 1 }] }],
      },
      "user",
    );
    const { error } = await client
      .from("projects")
      .update({ ai_disabled: true })
      .eq("id", blockedId);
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

  it("com AI_MOCK devolve {text} e grava a sugestão só com dados deste projeto", async () => {
    vi.stubEnv("AI_MOCK", "1");
    // Uma tarefa concluída entra nos eventos; a do outro projeto não.
    const { data: tasks } = await client
      .from("tasks")
      .select("id, title")
      .in("title", ["Wireframe", "Segredo"]);
    const wireframe = tasks!.find((t) => t.title === "Wireframe")!;
    await client.from("tasks").update({ status: "done" }).eq("id", wireframe.id);

    const response = await POST(noteRequest({ projectId }));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { text: string };
    expect(body.text.length).toBeGreaterThan(10);

    const { data: row, error } = await client
      .from("ai_suggestions")
      .select("kind, provider, project_id, input_json, output_json")
      .eq("kind", "resume-note")
      .eq("project_id", projectId)
      .single();
    if (error) throw error;
    expect(row).toMatchObject({ provider: "mock", output_json: body });
    const input = JSON.stringify(row.input_json);
    expect(input).toContain("Concluiu a tarefa");
    expect(input).toContain("Versão mobile");
    expect(input).not.toContain("Segredo");
  });

  it("projeto com ai_disabled responde 403 e não grava sugestão", async () => {
    vi.stubEnv("AI_MOCK", "1");
    const response = await POST(noteRequest({ projectId: blockedId }));
    expect(response.status).toBe(403);
    const { count } = await client
      .from("ai_suggestions")
      .select("id", { count: "exact", head: true })
      .eq("project_id", blockedId);
    expect(count).toBe(0);
  });

  it("projeto que não existe responde 404", async () => {
    vi.stubEnv("AI_MOCK", "1");
    const response = await POST(noteRequest({ projectId: randomUUID() }));
    expect(response.status).toBe(404);
  });

  it("corpo inválido responde 400", async () => {
    vi.stubEnv("AI_MOCK", "1");
    for (const body of ["{", { projectId: "não-é-uuid" }, {}]) {
      const response = await POST(noteRequest(body));
      expect(response.status).toBe(400);
    }
  });

  it("com a IA indisponível responde 503 com a mensagem e loga uma linha sem texto do usuário", async () => {
    vi.stubEnv("AI_MOCK", "");
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");
    vi.stubEnv("GEMINI_MODEL", "");
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("GROQ_MODEL", "");

    const response = await POST(noteRequest({ projectId }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: LIMIT_MESSAGE });
    const logged = vi.mocked(console.warn).mock.calls.map((c) => c.join(" "));
    expect(logged).toContainEqual(
      expect.stringMatching(
        /^\[ia\] resume-note indisponível: nenhum provedor configurado/,
      ),
    );
    expect(logged.join("\n")).not.toContain("Wireframe");
  });
});
