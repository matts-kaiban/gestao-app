import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "@/lib/data/categories";
import {
  createProject,
  createProjectFromStructure,
  getProjectBundle,
  listProjects,
  type StructureInput,
} from "@/lib/data/projects";
import {
  createStage,
  deleteStage,
  reorderStages,
  updateStage,
} from "@/lib/data/stages";
import {
  createTask,
  deleteTask,
  reorderTasks,
  updateTask,
} from "@/lib/data/tasks";
import type { Weight } from "@/lib/domain/types";
import { projectProgress } from "@/lib/domain/progress";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

const structure: StructureInput = {
  name: "Lançar o podcast",
  deadline: "2026-12-20",
  stages: [
    {
      name: "Planejamento",
      estWeeks: 1,
      tasks: [
        { title: "Definir formato", weight: 1 },
        { title: "Escolher nome", weight: 2 },
      ],
    },
    {
      name: "Produção",
      estWeeks: 2,
      tasks: [
        { title: "Gravar piloto", weight: 3 },
        { title: "Editar piloto", weight: 2 },
        { title: "Publicar", weight: 1 },
      ],
    },
  ],
};

describe.skipIf(!hasTestEnv)("camada de dados", () => {
  let sb: TestClient;

  beforeAll(async () => {
    ({ client: sb } = await createTestUser());
  });

  afterAll(async () => {
    await deleteTestUsers();
  });

  it("createProjectFromStructure cria 2 etapas e 5 tarefas na ordem, com origin='ai'", async () => {
    const { data: suggestion, error } = await sb
      .from("ai_suggestions")
      .insert({
        kind: "breakdown",
        provider: "mock",
        model: "mock",
        input_json: {},
        output_json: {},
      })
      .select("id")
      .single();
    expect(error).toBeNull();

    const projectId = await createProjectFromStructure(
      sb,
      structure,
      "ai",
      suggestion!.id,
    );

    const bundle = await getProjectBundle(sb, projectId);
    expect(bundle.project.name).toBe("Lançar o podcast");
    expect(bundle.project.deadline).toBe("2026-12-20");
    expect(bundle.stages.map((s) => [s.name, s.position])).toEqual([
      ["Planejamento", 0],
      ["Produção", 1],
    ]);
    expect(bundle.tasks).toHaveLength(5);

    const [planning, production] = bundle.stages;
    const titlesOf = (stageId: string) =>
      bundle.tasks
        .filter((t) => t.stageId === stageId)
        .map((t) => [t.title, t.weight, t.position]);
    expect(titlesOf(planning.id)).toEqual([
      ["Definir formato", 1, 0],
      ["Escolher nome", 2, 1],
    ]);
    expect(titlesOf(production.id)).toEqual([
      ["Gravar piloto", 3, 0],
      ["Editar piloto", 2, 1],
      ["Publicar", 1, 2],
    ]);

    const { data: rows } = await sb
      .from("tasks")
      .select("origin, ai_suggestion_id")
      .eq("project_id", projectId);
    expect(rows).toHaveLength(5);
    for (const row of rows!) {
      expect(row.origin).toBe("ai");
      expect(row.ai_suggestion_id).toBe(suggestion!.id);
    }

    const { data: stageRows } = await sb
      .from("stages")
      .select("est_weeks")
      .eq("project_id", projectId)
      .order("position");
    expect(stageRows!.map((s) => Number(s.est_weeks))).toEqual([1, 2]);
  });

  it("createProjectFromStructure apaga o projeto criado se uma inserção falhar", async () => {
    const name = `Estrutura quebrada ${crypto.randomUUID()}`;
    const broken: StructureInput = {
      name,
      stages: [
        { name: "Ok", tasks: [{ title: "Tarefa boa", weight: 1 }] },
        // Peso 4 viola o check do banco na segunda etapa.
        {
          name: "Falha",
          tasks: [{ title: "Peso inválido", weight: 4 as Weight }],
        },
      ],
    };
    await expect(
      createProjectFromStructure(sb, broken, "template"),
    ).rejects.toThrow();

    const { data } = await sb.from("projects").select("id").eq("name", name);
    expect(data).toEqual([]);
    const { data: orphanStages } = await sb
      .from("stages")
      .select("id")
      .eq("name", "Falha");
    expect(orphanStages).toEqual([]);
  });

  it("listProjects devolve progress calculado", async () => {
    const projectId = await createProject(sb, { name: "Com progresso" });
    const stage = await createStage(sb, { projectId, name: "Única" });
    const light = await createTask(sb, {
      projectId,
      stageId: stage.id,
      title: "Leve",
      weight: 1,
    });
    const heavy = await createTask(sb, {
      projectId,
      stageId: stage.id,
      title: "Pesada",
      weight: 3,
    });
    // Recorrente concluída não conta para o progresso.
    await createTask(sb, {
      projectId,
      title: "Revisar e-mails",
      weight: 3,
      status: "done",
      recurrence: { type: "daily" },
    });
    await updateTask(sb, heavy.id, { status: "done" });

    const paused = await createProject(sb, { name: "Pausado" });
    await sb.from("projects").update({ status: "paused" }).eq("id", paused);
    const archived = await createProject(sb, { name: "Arquivado" });
    await sb.from("projects").update({ status: "archived" }).eq("id", archived);

    const projects = await listProjects(sb);
    const withProgress = projects.find((p) => p.id === projectId)!;
    expect(withProgress.progress).toBe(75);

    const bundle = await getProjectBundle(sb, projectId);
    expect(withProgress.progress).toBe(projectProgress(bundle.tasks));
    expect(bundle.tasks.map((t) => t.id)).toContain(light.id);

    // Padrão: ativos e pausados; arquivado só quando pedido.
    const ids = projects.map((p) => p.id);
    expect(ids).toContain(paused);
    expect(ids).not.toContain(archived);
    const onlyArchived = await listProjects(sb, { status: ["archived"] });
    expect(onlyArchived.map((p) => p.id)).toEqual([archived]);
    expect(onlyArchived[0].progress).toBe(0);
  });

  it("listProjects pagina as tarefas: o progresso fica certo além de uma página", async () => {
    const projectId = await createProjectFromStructure(
      sb,
      {
        name: "Muitas tarefas",
        stages: [
          {
            name: "Única",
            tasks: [
              { title: "a", weight: 1 },
              { title: "b", weight: 2 },
              { title: "c", weight: 3 },
              { title: "d", weight: 1 },
              { title: "e", weight: 3 },
            ],
          },
        ],
      },
      "user",
    );
    const { tasks } = await getProjectBundle(sb, projectId);
    for (const title of ["c", "e"]) {
      await updateTask(sb, tasks.find((t) => t.title === title)!.id, {
        status: "done",
      });
    }

    // Página de 2 linhas: as tarefas desse usuário ocupam várias páginas.
    const { count } = await sb
      .from("tasks")
      .select("id", { count: "exact", head: true });
    expect(count).toBeGreaterThan(4);

    const paged = await listProjects(sb, { taskPageSize: 2 });
    const single = await listProjects(sb);
    expect(paged.find((p) => p.id === projectId)!.progress).toBe(60); // 6 de 10
    expect(paged.map((p) => [p.id, p.progress])).toEqual(
      single.map((p) => [p.id, p.progress]),
    );
  });

  it("getProjectBundle traz links e a nota de retomada mais recente", async () => {
    const projectId = await createProject(sb, {
      name: "Com links",
      color: "tertiary",
    });
    await sb.from("project_links").insert([
      { project_id: projectId, url: "https://b.example.com", position: 1 },
      { project_id: projectId, url: "https://a.example.com", position: 0 },
    ]);
    await sb.from("resume_notes").insert({
      project_id: projectId,
      text: "Nota antiga",
      created_at: "2026-01-01T10:00:00Z",
    });
    await sb
      .from("resume_notes")
      .insert({ project_id: projectId, text: "Nota nova" });

    const bundle = await getProjectBundle(sb, projectId);
    expect(bundle.project.color).toBe("tertiary");
    expect(bundle.links.map((l) => l.url)).toEqual([
      "https://a.example.com",
      "https://b.example.com",
    ]);
    expect(bundle.latestNote?.text).toBe("Nota nova");

    const empty = await getProjectBundle(
      sb,
      await createProject(sb, { name: "Sem nada" }),
    );
    expect(empty).toMatchObject({
      stages: [],
      tasks: [],
      links: [],
      latestNote: null,
    });
  });

  it("tarefas: cria no fim, conclui, move de projeto e apaga", async () => {
    const projectId = await createProject(sb, { name: "Tarefas" });
    const stage = await createStage(sb, { projectId, name: "Etapa" });
    const first = await createTask(sb, {
      projectId,
      stageId: stage.id,
      title: "Um",
    });
    const second = await createTask(sb, {
      projectId,
      stageId: stage.id,
      title: "Dois",
    });
    expect([first.position, second.position]).toEqual([0, 1]);
    expect(first.weight).toBe(1);
    expect(first.status).toBe("todo");

    const done = await updateTask(sb, first.id, { status: "done" });
    expect(done.completedAt).not.toBeNull();
    const reopened = await updateTask(sb, first.id, { status: "todo" });
    expect(reopened.completedAt).toBeNull();

    const renamed = await updateTask(sb, second.id, {
      title: "Dois (revisado)",
      weight: 2,
      dueDate: "2026-11-10",
    });
    expect(renamed).toMatchObject({
      title: "Dois (revisado)",
      weight: 2,
      dueDate: "2026-11-10",
    });

    // Mover para outro projeto sem dizer a etapa limpa stage_id na mesma atualização.
    const other = await createProject(sb, { name: "Outro" });
    const moved = await updateTask(sb, second.id, { projectId: other });
    expect(moved.projectId).toBe(other);
    expect(moved.stageId).toBeNull();

    const loose = await createTask(sb, { title: "Avulsa" });
    expect(loose.projectId).toBeNull();

    await deleteTask(sb, first.id);
    const { data } = await sb.from("tasks").select("id").eq("id", first.id);
    expect(data).toEqual([]);
  });

  it("reorderTasks e reorderStages gravam position = índice", async () => {
    const projectId = await createProject(sb, { name: "Reordenar" });
    const a = await createStage(sb, { projectId, name: "A" });
    const b = await createStage(sb, { projectId, name: "B" });
    const c = await createStage(sb, { projectId, name: "C" });
    expect([a.position, b.position, c.position]).toEqual([0, 1, 2]);

    await reorderStages(sb, projectId, [c.id, a.id, b.id]);
    const t1 = await createTask(sb, { projectId, stageId: a.id, title: "1" });
    const t2 = await createTask(sb, { projectId, stageId: a.id, title: "2" });
    const t3 = await createTask(sb, { projectId, stageId: a.id, title: "3" });
    await reorderTasks(sb, a.id, [t3.id, t1.id, t2.id]);

    const bundle = await getProjectBundle(sb, projectId);
    expect(bundle.stages.map((s) => s.name)).toEqual(["C", "A", "B"]);
    expect(bundle.tasks.map((t) => [t.title, t.position])).toEqual([
      ["3", 0],
      ["1", 1],
      ["2", 2],
    ]);

    const renamed = await updateStage(sb, b.id, { name: "B2", estWeeks: 3 });
    expect(renamed.name).toBe("B2");
    await deleteStage(sb, b.id);
    const after = await getProjectBundle(sb, projectId);
    expect(after.stages.map((s) => s.name)).toEqual(["C", "A"]);
  });

  it("categorias: cria, lista, renomeia e apaga", async () => {
    const category = await createCategory(sb, {
      name: "Trabalho",
      color: "primary",
    });
    expect((await listCategories(sb)).map((c) => c.name)).toContain("Trabalho");
    const renamed = await updateCategory(sb, category.id, {
      name: "Trabalho ✦",
    });
    expect(renamed.name).toBe("Trabalho ✦");

    const projectId = await createProject(sb, {
      name: "Com categoria",
      categoryId: category.id,
    });
    await deleteCategory(sb, category.id);
    expect((await listCategories(sb)).map((c) => c.id)).not.toContain(
      category.id,
    );
    const bundle = await getProjectBundle(sb, projectId);
    expect(bundle.project.category_id).toBeNull();
  });
});
