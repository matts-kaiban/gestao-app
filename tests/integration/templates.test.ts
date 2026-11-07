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

import { POST as breakdownPOST } from "@/app/api/ai/breakdown/route";
import { buildLearningContext } from "@/lib/ai/context";
import { createInboxItem } from "@/lib/data/inbox";
import { must } from "@/lib/data/mappers";
import {
  createProjectFromStructure,
  getProjectBundle,
} from "@/lib/data/projects";
import { createTask } from "@/lib/data/tasks";
import {
  applyTemplate,
  listTemplates,
  saveAsTemplate,
} from "@/lib/data/templates";
import { requireUser } from "@/lib/supabase/server";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

/** Etapas → títulos das tarefas, na ordem das posições. */
async function outline(client: TestClient, projectId: string) {
  const { stages, tasks } = await getProjectBundle(client, projectId);
  return [...stages]
    .sort((a, b) => a.position - b.position)
    .map((s) => ({
      name: s.name,
      tasks: tasks
        .filter((t) => t.stageId === s.id)
        .sort((a, b) => a.position - b.position)
        .map((t) => ({ title: t.title, weight: t.weight })),
    }));
}

function breakdownRequest(body: unknown): Request {
  return new Request("http://localhost/api/ai/breakdown", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe.skipIf(!hasTestEnv)("modelos (IA8)", () => {
  let client: TestClient;
  let userId: string;
  let sourceId: string;

  beforeAll(async () => {
    ({ client, userId } = await createTestUser());
    sourceId = await createProjectFromStructure(
      client,
      {
        name: "Site da Padaria",
        stages: [
          {
            name: "Descoberta",
            estWeeks: 1,
            tasks: [
              { title: "Briefing", weight: 2 },
              { title: "Mapa do site", weight: 1 },
            ],
          },
          {
            name: "Design",
            estWeeks: 2,
            tasks: [
              { title: "Wireframe", weight: 3 },
              { title: "Versão mobile", weight: 2 },
            ],
          },
          { name: "Lançamento", tasks: [{ title: "Publicar", weight: 1 }] },
        ],
      },
      "user",
    );
    // Uma concluída, uma em andamento com data e uma recorrente (fica de fora).
    const { stages, tasks } = await getProjectBundle(client, sourceId);
    const briefing = tasks.find((t) => t.title === "Briefing")!;
    const wireframe = tasks.find((t) => t.title === "Wireframe")!;
    must(
      await client
        .from("tasks")
        .update({ status: "done", completed_at: new Date().toISOString() })
        .eq("id", briefing.id)
        .select("id"),
    );
    must(
      await client
        .from("tasks")
        .update({ status: "doing", due_date: "2026-12-01" })
        .eq("id", wireframe.id)
        .select("id"),
    );
    await createTask(client, {
      title: "Responder e-mails do cliente",
      projectId: sourceId,
      stageId: stages.find((s) => s.name === "Design")!.id,
      recurrence: { type: "daily" },
    });
  });

  afterAll(async () => {
    await deleteTestUsers();
  });

  it("saveAsTemplate + applyTemplate recria as mesmas etapas e tarefas em ordem, com status todo", async () => {
    const templateId = await saveAsTemplate(client, sourceId, "Modelo de site");

    const templates = await listTemplates(client);
    expect(templates.map((t) => t.name)).toContain("Modelo de site");
    const summary = templates.find((t) => t.id === templateId)!;
    expect(summary).toMatchObject({ aiDisabled: false, stages: 3, tasks: 5 });

    const projectId = await applyTemplate(client, templateId, {
      name: "Site da Confeitaria",
    });
    expect(projectId).not.toBe(sourceId);

    const expected = [
      {
        name: "Descoberta",
        tasks: [
          { title: "Briefing", weight: 2 },
          { title: "Mapa do site", weight: 1 },
        ],
      },
      {
        name: "Design",
        tasks: [
          { title: "Wireframe", weight: 3 },
          { title: "Versão mobile", weight: 2 },
        ],
      },
      { name: "Lançamento", tasks: [{ title: "Publicar", weight: 1 }] },
    ];
    expect(await outline(client, projectId)).toEqual(expected);

    const { project, tasks, stages } = await getProjectBundle(
      client,
      projectId,
    );
    expect(project.name).toBe("Site da Confeitaria");
    expect(project.ai_disabled).toBe(false);
    // Sem status, datas nem recorrência do projeto de origem.
    for (const task of tasks) {
      expect(task.status).toBe("todo");
      expect(task.dueDate).toBeNull();
      expect(task.completedAt).toBeNull();
      expect(task.recurrence).toBeNull();
    }
    expect(tasks.map((t) => t.title)).not.toContain(
      "Responder e-mails do cliente",
    );
    const { data: origins } = await client
      .from("tasks")
      .select("origin")
      .eq("project_id", projectId);
    expect(new Set(origins?.map((o) => o.origin))).toEqual(
      new Set(["template"]),
    );
    const { data: weeks } = await client
      .from("stages")
      .select("name, est_weeks")
      .in(
        "id",
        stages.map((s) => s.id),
      );
    expect(weeks?.find((s) => s.name === "Design")?.est_weeks).toBe(2);

    // O projeto de origem continua igual.
    const source = await getProjectBundle(client, sourceId);
    expect(source.tasks.find((t) => t.title === "Briefing")?.status).toBe(
      "done",
    );
  });

  it("applyTemplate usa a categoria do modelo, a não ser que outra seja escolhida", async () => {
    const category = must(
      await client
        .from("categories")
        .insert({ name: "Freela" })
        .select("id")
        .single(),
    );
    must(
      await client
        .from("projects")
        .update({ category_id: category.id })
        .eq("id", sourceId)
        .select("id"),
    );
    const templateId = await saveAsTemplate(client, sourceId, "Com categoria");
    const withCategory = await applyTemplate(client, templateId, {
      name: "Herdou a categoria",
    });
    const noCategory = await applyTemplate(client, templateId, {
      name: "Sem categoria",
      categoryId: null,
    });
    const a = await getProjectBundle(client, withCategory);
    const b = await getProjectBundle(client, noCategory);
    expect(a.project.category_id).toBe(category.id);
    expect(b.project.category_id).toBeNull();
  });

  describe("modelo de projeto ai_disabled (privacidade)", () => {
    let blockedTemplateId: string;

    beforeAll(async () => {
      const blocked = await createProjectFromStructure(
        client,
        {
          name: "Cliente Sigiloso",
          stages: [
            {
              name: "Etapa confidencial",
              tasks: [{ title: "Tarefa ultrassecreta", weight: 2 }],
            },
          ],
        },
        "user",
      );
      must(
        await client
          .from("projects")
          .update({ ai_disabled: true })
          .eq("id", blocked)
          .select("id"),
      );
      blockedTemplateId = await saveAsTemplate(
        client,
        blocked,
        "Modelo sigiloso",
      );
    });

    beforeEach(() => {
      vi.mocked(requireUser).mockResolvedValue({
        supabase: client,
        user: { id: userId } as User,
      });
      vi.stubEnv("AI_MOCK", "1");
    });

    afterEach(() => {
      vi.mocked(requireUser).mockReset();
      vi.unstubAllEnvs();
    });

    it("herda o ai_disabled do projeto e fica fora do contexto da IA", async () => {
      const templates = await listTemplates(client);
      expect(
        templates.find((t) => t.id === blockedTemplateId)?.aiDisabled,
      ).toBe(true);

      const context = await buildLearningContext(client, {
        ideaText: "site sigiloso",
        templateId: blockedTemplateId,
      });
      expect(context.template).toBeUndefined();
      expect(JSON.stringify(context)).not.toContain("ultrassecreta");
    });

    it("breakdown e regenerate ignoram o modelo: nada dele vai para input_json", async () => {
      const item = await createInboxItem(client, "novo site para um cliente");

      const first = await breakdownPOST(
        breakdownRequest({
          inboxItemId: item.id,
          answers: {},
          templateId: blockedTemplateId,
        }),
      );
      expect(first.status).toBe(200);
      const firstBody = (await first.json()) as {
        result: Record<string, unknown>;
      };

      const second = await breakdownPOST(
        breakdownRequest({
          inboxItemId: item.id,
          answers: {},
          templateId: blockedTemplateId,
          previous: firstBody.result,
        }),
      );
      expect(second.status).toBe(200);

      const { data: rows, error } = await client
        .from("ai_suggestions")
        .select("kind, input_json")
        .eq("inbox_item_id", item.id);
      if (error) throw error;
      expect(rows.map((r) => r.kind).sort()).toEqual([
        "breakdown",
        "regenerate",
      ]);
      for (const row of rows) {
        const input = JSON.stringify(row.input_json);
        expect(input).not.toContain("ultrassecreta");
        expect(input).not.toContain("Etapa confidencial");
        expect(input).not.toContain("Modelo sigiloso");
      }
    });

    it("dá para aplicar o modelo à mão (sem IA), e o projeto novo também fica fora da IA", async () => {
      const projectId = await applyTemplate(client, blockedTemplateId, {
        name: "Outro cliente sigiloso",
      });
      expect(await outline(client, projectId)).toEqual([
        {
          name: "Etapa confidencial",
          tasks: [{ title: "Tarefa ultrassecreta", weight: 2 }],
        },
      ]);
      const { project } = await getProjectBundle(client, projectId);
      expect(project.ai_disabled).toBe(true);
    });
  });
});
