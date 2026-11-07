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

import { POST as splitPOST } from "@/app/api/ai/split-task/route";
import { POST as stagePOST } from "@/app/api/ai/stage-tasks/route";
import { must } from "@/lib/data/mappers";
import {
  createProjectFromStructure,
  getProjectBundle,
} from "@/lib/data/projects";
import {
  addLinkAttachment,
  listAttachments,
  uploadAttachment,
} from "@/lib/data/attachments";
import { setTaskTags, upsertTag } from "@/lib/data/tags";
import {
  addTasksToStage,
  createTask,
  getTaskDetail,
  splitTask,
  updateTask,
} from "@/lib/data/tasks";
import { requireUser } from "@/lib/supabase/server";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

/** Mensagem do 503 das rotas de IA no meio do projeto (Ruling R20). */
const LIMIT_MESSAGE =
  "A IA gratuita atingiu o limite agora. Tente de novo em alguns minutos.";

function post(route: string, body: unknown): Request {
  return new Request(`http://localhost/api/ai/${route}`, {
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

describe("rotas de IA no meio do projeto sem sessão", () => {
  it("split-task e stage-tasks respondem 401", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_teste");
    const split = await splitPOST(post("split-task", { taskId: randomUUID() }));
    expect(split.status).toBe(401);
    const stage = await stagePOST(
      post("stage-tasks", { projectId: randomUUID(), stageId: randomUUID() }),
    );
    expect(stage.status).toBe(401);
  });
});

describe.skipIf(!hasTestEnv)("IA no meio do projeto (IA9)", () => {
  let client: TestClient;
  let userId: string;
  let projectId: string;
  let blockedId: string;
  let otherUser: { client: TestClient; userId: string };

  async function bundle(id: string) {
    return getProjectBundle(client, id);
  }

  async function stageByName(id: string, name: string) {
    const { stages } = await bundle(id);
    return stages.find((s) => s.name === name)!;
  }

  async function taskByTitle(id: string, title: string) {
    const { tasks } = await bundle(id);
    return tasks.find((t) => t.title === title)!;
  }

  beforeAll(async () => {
    ({ client, userId } = await createTestUser());
    otherUser = await createTestUser();
    projectId = await createProjectFromStructure(
      client,
      {
        name: "Site da Alfamarine",
        stages: [
          {
            name: "Design",
            tasks: [
              { title: "Wireframe", weight: 2 },
              { title: "Montar a página inicial", weight: 3 },
              { title: "Versão mobile", weight: 2 },
            ],
          },
          { name: "Lançamento", tasks: [{ title: "Publicar", weight: 1 }] },
        ],
      },
      "user",
    );
    blockedId = await createProjectFromStructure(
      client,
      {
        name: "Cliente Sigiloso",
        stages: [
          {
            name: "Etapa secreta",
            tasks: [{ title: "Tarefa secreta", weight: 3 }],
          },
        ],
      },
      "user",
    );
    must(
      await client
        .from("projects")
        .update({ ai_disabled: true })
        .eq("id", blockedId)
        .select("id"),
    );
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

  describe("POST /api/ai/split-task", () => {
    it("com AI_MOCK devolve as tarefas, grava a sugestão e não muda nada", async () => {
      vi.stubEnv("AI_MOCK", "1");
      const task = await taskByTitle(projectId, "Montar a página inicial");
      const before = await bundle(projectId);

      const response = await splitPOST(post("split-task", { taskId: task.id }));
      expect(response.status).toBe(200);
      const body = (await response.json()) as {
        suggestionId: string;
        result: { tasks: { title: string; weight: number }[] };
      };
      expect(body.result.tasks.map((t) => t.title)).toEqual([
        "Listar as seções da página",
        "Montar a estrutura em HTML",
        "Aplicar os estilos",
        "Revisar no celular",
      ]);

      const row = must(
        await client
          .from("ai_suggestions")
          .select("kind, provider, project_id, input_json, output_json")
          .eq("id", body.suggestionId)
          .single(),
      );
      expect(row).toMatchObject({
        kind: "split-task",
        provider: "mock",
        project_id: projectId,
      });
      expect(row.output_json).toEqual(body.result);
      const input = JSON.stringify(row.input_json);
      expect(input).toContain("Montar a página inicial");
      expect(input).not.toContain("Tarefa secreta");

      // IA10: só sugere.
      expect((await bundle(projectId)).tasks).toEqual(before.tasks);
    });

    it("split-task em projeto ai_disabled responde 403", async () => {
      vi.stubEnv("AI_MOCK", "1");
      const task = await taskByTitle(blockedId, "Tarefa secreta");
      const response = await splitPOST(post("split-task", { taskId: task.id }));
      expect(response.status).toBe(403);
      const { count } = await client
        .from("ai_suggestions")
        .select("id", { count: "exact", head: true })
        .eq("project_id", blockedId);
      expect(count).toBe(0);
    });

    it("tarefa inexistente ou de outra pessoa responde 404", async () => {
      vi.stubEnv("AI_MOCK", "1");
      const missing = await splitPOST(
        post("split-task", { taskId: randomUUID() }),
      );
      expect(missing.status).toBe(404);

      const foreign = await createTask(otherUser.client, {
        title: "Tarefa de outra pessoa",
      });
      const other = await splitPOST(post("split-task", { taskId: foreign.id }));
      expect(other.status).toBe(404);
    });

    it("corpo inválido responde 400", async () => {
      vi.stubEnv("AI_MOCK", "1");
      for (const body of ["{", {}, { taskId: "não-é-uuid" }]) {
        const response = await splitPOST(post("split-task", body));
        expect(response.status).toBe(400);
      }
    });

    it("tarefa avulsa (sem projeto, logo sem etapa) responde 400 e não chama a IA", async () => {
      vi.stubEnv("AI_MOCK", "1");
      const loose = await createTask(client, { title: "Avulsa grande" });
      const response = await splitPOST(
        post("split-task", { taskId: loose.id }),
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "Só dá para dividir tarefas de um projeto.",
      });
      const { count } = await client
        .from("ai_suggestions")
        .select("id", { count: "exact", head: true })
        .eq("kind", "split-task")
        .contains("input_json", { task: { title: "Avulsa grande" } });
      expect(count).toBe(0);
    });

    it("com a IA indisponível responde 503 e loga uma linha sem o texto", async () => {
      stubNoProviders();
      const task = await taskByTitle(projectId, "Wireframe");
      const response = await splitPOST(post("split-task", { taskId: task.id }));
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: LIMIT_MESSAGE });
      const logged = vi.mocked(console.warn).mock.calls.map((c) => c.join(" "));
      expect(logged).toContainEqual(
        expect.stringMatching(
          /^\[ia\] split-task indisponível: nenhum provedor configurado/,
        ),
      );
      expect(logged.join("\n")).not.toContain("Wireframe");
    });
  });

  describe("POST /api/ai/stage-tasks", () => {
    it("com AI_MOCK devolve as tarefas, grava a sugestão e não muda nada", async () => {
      vi.stubEnv("AI_MOCK", "1");
      const stage = await stageByName(projectId, "Lançamento");
      const before = await bundle(projectId);

      const response = await stagePOST(
        post("stage-tasks", { projectId, stageId: stage.id }),
      );
      expect(response.status).toBe(200);
      const body = (await response.json()) as {
        suggestionId: string;
        result: { tasks: { title: string }[] };
      };
      expect(body.result.tasks).toHaveLength(3);

      const row = must(
        await client
          .from("ai_suggestions")
          .select("kind, project_id, input_json")
          .eq("id", body.suggestionId)
          .single(),
      );
      expect(row).toMatchObject({ kind: "stage-tasks", project_id: projectId });
      const input = JSON.stringify(row.input_json);
      expect(input).toContain("Lançamento");
      expect(input).toContain("Wireframe");
      expect(input).not.toContain("Tarefa secreta");
      expect((await bundle(projectId)).tasks).toEqual(before.tasks);
    });

    it("projeto ai_disabled responde 403", async () => {
      vi.stubEnv("AI_MOCK", "1");
      const stage = await stageByName(blockedId, "Etapa secreta");
      const response = await stagePOST(
        post("stage-tasks", { projectId: blockedId, stageId: stage.id }),
      );
      expect(response.status).toBe(403);
    });

    it("projeto inexistente ou etapa de outro projeto responde 404", async () => {
      vi.stubEnv("AI_MOCK", "1");
      const stage = await stageByName(projectId, "Design");
      const missing = await stagePOST(
        post("stage-tasks", { projectId: randomUUID(), stageId: stage.id }),
      );
      expect(missing.status).toBe(404);

      const other = await createProjectFromStructure(
        client,
        { name: "Outro projeto", stages: [{ name: "Etapa", tasks: [] }] },
        "user",
      );
      const wrongStage = await stagePOST(
        post("stage-tasks", { projectId: other, stageId: stage.id }),
      );
      expect(wrongStage.status).toBe(404);
    });

    it("corpo inválido responde 400", async () => {
      vi.stubEnv("AI_MOCK", "1");
      for (const body of [
        "{",
        {},
        { projectId: randomUUID() },
        { projectId: "x", stageId: randomUUID() },
      ]) {
        const response = await stagePOST(post("stage-tasks", body));
        expect(response.status).toBe(400);
      }
    });

    it("com a IA indisponível responde 503 e loga uma linha sem o texto", async () => {
      stubNoProviders();
      const stage = await stageByName(projectId, "Design");
      const response = await stagePOST(
        post("stage-tasks", { projectId, stageId: stage.id }),
      );
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: LIMIT_MESSAGE });
      const logged = vi.mocked(console.warn).mock.calls.map((c) => c.join(" "));
      expect(logged).toContainEqual(
        expect.stringMatching(
          /^\[ia\] stage-tasks indisponível: nenhum provedor configurado/,
        ),
      );
      expect(logged.join("\n")).not.toContain("Wireframe");
    });
  });

  describe("confirmação", () => {
    it("confirmar split substitui a tarefa e grava evento deleted + created", async () => {
      const id = await createProjectFromStructure(
        client,
        {
          name: "Projeto do split",
          stages: [
            {
              name: "Etapa",
              tasks: [
                { title: "Antes", weight: 1 },
                { title: "Tarefa grande", weight: 3 },
                { title: "Depois", weight: 1 },
              ],
            },
          ],
        },
        "user",
      );
      const original = await taskByTitle(id, "Tarefa grande");
      const suggestion = must(
        await client
          .from("ai_suggestions")
          .insert({
            kind: "split-task",
            provider: "mock",
            model: "fixture",
            input_json: {},
            output_json: {},
            project_id: id,
          })
          .select("id")
          .single(),
      );

      const created = await splitTask(
        client,
        original.id,
        [
          { title: "Parte 1", weight: 1 },
          { title: "Parte 2", weight: 2 },
          { title: "Parte 3", weight: 2 },
        ],
        suggestion.id,
      );
      expect(created).toHaveLength(3);

      const { tasks } = await bundle(id);
      const ordered = [...tasks].sort((a, b) => a.position - b.position);
      expect(ordered.map((t) => [t.title, t.position])).toEqual([
        ["Antes", 0],
        ["Parte 1", 1],
        ["Parte 2", 2],
        ["Parte 3", 3],
        ["Depois", 4],
      ]);
      expect(ordered.every((t) => t.stageId === original.stageId)).toBe(true);
      expect(tasks.some((t) => t.id === original.id)).toBe(false);

      const { data: rows } = await client
        .from("tasks")
        .select("id, origin, ai_suggestion_id, status")
        .in("id", created);
      expect(rows).toHaveLength(3);
      for (const row of rows ?? [])
        expect(row).toMatchObject({
          origin: "ai",
          ai_suggestion_id: suggestion.id,
          status: "todo",
        });

      const deleted = must(
        await client
          .from("task_events")
          .select("type, from_json")
          .eq("task_id", original.id)
          .eq("type", "deleted"),
      );
      expect(deleted).toHaveLength(1);
      expect((deleted[0].from_json as { title?: string } | null)?.title).toBe(
        "Tarefa grande",
      );
      const createdEvents = must(
        await client
          .from("task_events")
          .select("task_id, to_json")
          .eq("type", "created")
          .in("task_id", created),
      );
      expect(createdEvents).toHaveLength(3);
      for (const e of createdEvents)
        expect((e.to_json as { origin?: string }).origin).toBe("ai");
    });

    it("se a criação falhar, a tarefa original continua e a vizinha não anda", async () => {
      const id = await createProjectFromStructure(
        client,
        {
          name: "Split que falha",
          stages: [
            {
              name: "Etapa",
              tasks: [
                { title: "Fica", weight: 2 },
                { title: "Vizinha", weight: 1 },
              ],
            },
          ],
        },
        "user",
      );
      const original = await taskByTitle(id, "Fica");
      const positions = async () =>
        Object.fromEntries(
          (await bundle(id)).tasks.map((t) => [t.title, t.position]),
        );
      expect(await positions()).toEqual({ Fica: 0, Vizinha: 1 });

      const failures: Parameters<typeof splitTask>[2][] = [
        // A falha vem depois do deslocamento da vizinha: o rollback desfaz.
        [
          { title: "Válida", weight: 1 },
          { title: "Outra válida", weight: 1 },
          { title: "   ", weight: 1 },
        ],
        [
          { title: "Válida", weight: 1 },
          { title: "Peso inválido", weight: 7 as 1 },
        ],
        [
          { title: "Válida", weight: 1 },
          { title: "x".repeat(301), weight: 1 },
        ],
        [],
        Array.from({ length: 51 }, (_, i) => ({
          title: `Parte ${i}`,
          weight: 1 as const,
        })),
      ];
      for (const parts of failures)
        await expect(
          splitTask(client, original.id, parts),
        ).rejects.toBeTruthy();

      expect(await positions()).toEqual({ Fica: 0, Vizinha: 1 });
    });

    it("split_task recusa tarefa recorrente ou concluída", async () => {
      const id = await createProjectFromStructure(
        client,
        {
          name: "Split recusado",
          stages: [
            { name: "Etapa", tasks: [{ title: "Concluída", weight: 2 }] },
          ],
        },
        "user",
      );
      const { stages, tasks } = await bundle(id);
      must(
        await client
          .from("tasks")
          .update({ status: "done" })
          .eq("id", tasks[0].id)
          .select("id"),
      );
      const recurring = await createTask(client, {
        title: "Todo dia",
        projectId: id,
        stageId: stages[0].id,
        recurrence: { type: "daily" },
      });
      for (const taskId of [tasks[0].id, recurring.id]) {
        const { error } = await client.rpc("split_task", {
          p_task_id: taskId,
          p_tasks: [{ title: "Parte", weight: 1 }],
        });
        expect(error?.code).toBe("22023");
      }
      expect((await bundle(id)).tasks.map((t) => t.title).sort()).toEqual([
        "Concluída",
        "Todo dia",
      ]);
    });

    it("a primeira parte fica com a descrição, a data, as etiquetas e os anexos da original", async () => {
      const id = await createProjectFromStructure(
        client,
        {
          name: "Split preserva",
          stages: [
            { name: "Etapa", tasks: [{ title: "Com tudo", weight: 3 }] },
          ],
        },
        "user",
      );
      const original = await taskByTitle(id, "Com tudo");
      const description = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Usar o layout aprovado" }],
          },
        ],
      };
      await updateTask(client, original.id, {
        descriptionJson: description,
        descriptionText: "Usar o layout aprovado",
        dueDate: "2026-12-10",
        waitingOn: "Cliente",
      });
      const tag = await upsertTag(client, { name: "Urgente", color: "error" });
      await setTaskTags(client, original.id, [tag.id]);
      const file = await uploadAttachment(
        client,
        original.id,
        new File(["y".repeat(1024)], "nota.txt", { type: "text/plain" }),
      );
      const link = await addLinkAttachment(client, original.id, {
        url: "https://example.com/briefing",
      });

      const [first, second] = await splitTask(client, original.id, [
        { title: "Parte 1", weight: 1 },
        { title: "Parte 2", weight: 2 },
      ]);

      const detail = await getTaskDetail(client, first);
      expect(detail).toMatchObject({
        title: "Parte 1",
        descriptionText: "Usar o layout aprovado",
        descriptionJson: description,
        dueDate: "2026-12-10",
        waitingOn: "Cliente",
        tagIds: [tag.id],
      });
      const rest = await getTaskDetail(client, second);
      expect(rest).toMatchObject({
        descriptionText: null,
        dueDate: null,
        waitingOn: null,
        tagIds: [],
      });

      const attachments = await listAttachments(client, first);
      expect(attachments.map((a) => a.id).sort()).toEqual(
        [file.id, link.id].sort(),
      );
      expect(await listAttachments(client, second)).toEqual([]);
      // O arquivo continua no bucket, no mesmo caminho, e abre.
      const moved = attachments.find((a) => a.id === file.id)!;
      expect(moved.storage_path_or_url).toBe(file.storage_path_or_url);
      const { data: blob, error } = await client.storage
        .from("attachments")
        .download(moved.storage_path_or_url);
      if (error) throw error;
      expect(blob.size).toBe(1024);
    });

    it("não divide tarefa de outra pessoa", async () => {
      const foreign = await createTask(otherUser.client, {
        title: "Alheia",
      });
      await expect(
        splitTask(client, foreign.id, [{ title: "Invasão", weight: 1 }]),
      ).rejects.toBeTruthy();
      const { data } = await otherUser.client
        .from("tasks")
        .select("title")
        .eq("id", foreign.id);
      expect(data).toEqual([{ title: "Alheia" }]);
    });

    it("tarefas sugeridas para a etapa entram no fim dela, com origin ai", async () => {
      const stage = await stageByName(projectId, "Lançamento");
      const ids = await addTasksToStage(client, stage.id, [
        { title: "Testar em celulares", weight: 1 },
        { title: "Apontar o domínio", weight: 2 },
      ]);
      expect(ids).toHaveLength(2);
      const { tasks } = await bundle(projectId);
      const inStage = tasks
        .filter((t) => t.stageId === stage.id)
        .sort((a, b) => a.position - b.position)
        .map((t) => t.title);
      expect(inStage).toEqual([
        "Publicar",
        "Testar em celulares",
        "Apontar o domínio",
      ]);
      const { data: rows } = await client
        .from("tasks")
        .select("origin, project_id")
        .in("id", ids);
      for (const row of rows ?? [])
        expect(row).toEqual({ origin: "ai", project_id: projectId });
    });
  });
});
