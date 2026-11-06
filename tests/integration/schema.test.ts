import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

type Json = Record<string, unknown>;

describe.skipIf(!hasTestEnv)("esquema", () => {
  let db: TestClient;

  beforeAll(async () => {
    ({ client: db } = await createTestUser());
  });

  afterAll(async () => {
    await deleteTestUsers();
  });

  async function newProject(fields: {
    name: string;
    category_id?: string;
    ai_disabled?: boolean;
  }) {
    const { data, error } = await db
      .from("projects")
      .insert(fields)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  it("apagar etapa apaga as tarefas dela e grava evento deleted com snapshot", async () => {
    const project = await newProject({ name: "Reforma da cozinha" });
    const { data: stage, error: stageError } = await db
      .from("stages")
      .insert({ project_id: project.id, name: "Orçamentos", position: 0 })
      .select()
      .single();
    expect(stageError).toBeNull();

    const { data: tasks, error: tasksError } = await db
      .from("tasks")
      .insert([
        {
          project_id: project.id,
          stage_id: stage!.id,
          title: "Pedir orçamento ao marceneiro",
          weight: 2,
        },
        // insert em lote: as linhas precisam ter as mesmas chaves (o PostgREST manda null nas que faltam)
        {
          project_id: project.id,
          stage_id: null,
          title: "Tarefa fora da etapa",
          weight: 1,
        },
      ])
      .select();
    expect(tasksError).toBeNull();
    const [inStage, outside] = tasks!;

    const del = await db.from("stages").delete().eq("id", stage!.id);
    expect(del.error).toBeNull();

    const remaining = await db
      .from("tasks")
      .select("id")
      .eq("project_id", project.id);
    expect(remaining.data!.map((t) => t.id)).toEqual([outside.id]);

    const events = await db
      .from("task_events")
      .select("type, project_id, from_json, to_json")
      .eq("task_id", inStage.id)
      .eq("type", "deleted");
    expect(events.error).toBeNull();
    expect(events.data).toHaveLength(1);
    const snapshot = events.data![0].from_json as Json;
    expect(snapshot.title).toBe("Pedir orçamento ao marceneiro");
    expect(snapshot.weight).toBe(2);
    expect(snapshot).not.toHaveProperty("fts"); // o tsvector gerado não entra na cópia
    expect(events.data![0].project_id).toBe(project.id);
  });

  it("apagar projeto apaga etapas e tarefas e grava eventos deleted com snapshot", async () => {
    const project = await newProject({ name: "Mudança de casa" });
    const { data: stage } = await db
      .from("stages")
      .insert({ project_id: project.id, name: "Caixas", position: 0 })
      .select()
      .single();
    const { data: tasks, error: tasksError } = await db
      .from("tasks")
      .insert([
        {
          project_id: project.id,
          stage_id: stage!.id,
          title: "Comprar caixas",
        },
        {
          project_id: project.id,
          stage_id: null,
          title: "Avisar o condomínio",
        },
      ])
      .select();
    expect(tasksError).toBeNull();
    const taskIds = tasks!.map((t) => t.id);

    const del = await db.from("projects").delete().eq("id", project.id);
    expect(del.error).toBeNull();

    const stagesLeft = await db
      .from("stages")
      .select("id")
      .eq("project_id", project.id);
    expect(stagesLeft.data).toHaveLength(0);
    const tasksLeft = await db.from("tasks").select("id").in("id", taskIds);
    expect(tasksLeft.data).toHaveLength(0);

    const events = await db
      .from("task_events")
      .select("task_id, project_id, from_json")
      .eq("type", "deleted")
      .in("task_id", taskIds);
    expect(events.error).toBeNull();
    const titles = events.data!.map((e) => (e.from_json as Json).title).sort();
    expect(titles).toEqual(["Avisar o condomínio", "Comprar caixas"]);
    expect(events.data!.every((e) => e.project_id === project.id)).toBe(true);
    expect(events.data!.every((e) => !("fts" in (e.from_json as Json)))).toBe(
      true,
    );
  });

  it("etapa da tarefa precisa ser do mesmo projeto da tarefa", async () => {
    const p1 = await newProject({ name: "Projeto um" });
    const p2 = await newProject({ name: "Projeto dois" });
    const { data: stageOfP1 } = await db
      .from("stages")
      .insert({ project_id: p1.id, name: "Etapa de P1" })
      .select()
      .single();

    const crossed = await db
      .from("tasks")
      .insert({ project_id: p2.id, stage_id: stageOfP1!.id, title: "cruzada" });
    expect(crossed.error).not.toBeNull();

    const noProject = await db
      .from("tasks")
      .insert({
        project_id: null,
        stage_id: stageOfP1!.id,
        title: "sem projeto",
      });
    expect(noProject.error).not.toBeNull();

    const ok = await db
      .from("tasks")
      .insert({ project_id: p1.id, stage_id: stageOfP1!.id, title: "certa" });
    expect(ok.error).toBeNull();
  });

  it("insert grava created e update grava um evento por mudança, só com os campos alterados", async () => {
    const project = await newProject({ name: "Histórico" });
    const { data: task } = await db
      .from("tasks")
      .insert({ project_id: project.id, title: "Rascunho", position: 0 })
      .select()
      .single();

    const upd = await db
      .from("tasks")
      .update({
        title: "Versão final",
        status: "doing",
        weight: 3,
        position: 5,
      })
      .eq("id", task!.id);
    expect(upd.error).toBeNull();

    const { data: events } = await db
      .from("task_events")
      .select("type, from_json, to_json")
      .eq("task_id", task!.id);
    const byType = Object.fromEntries(events!.map((e) => [e.type, e]));

    expect(Object.keys(byType).sort()).toEqual(
      [
        "created",
        "moved",
        "renamed",
        "status_changed",
        "weight_changed",
      ].sort(),
    );
    expect(byType.renamed.from_json).toEqual({ title: "Rascunho" });
    expect(byType.renamed.to_json).toEqual({ title: "Versão final" });
    expect(byType.moved.from_json).toEqual({ position: 0 });
    expect(byType.moved.to_json).toEqual({ position: 5 });
    expect(byType.status_changed.from_json).toEqual({ status: "todo" });
    expect(byType.status_changed.to_json).toEqual({ status: "doing" });
    expect(byType.weight_changed.from_json).toEqual({ weight: 1 });
    expect(byType.weight_changed.to_json).toEqual({ weight: 3 });

    // update que não muda nada rastreado não gera evento
    await db
      .from("tasks")
      .update({ description_text: "detalhes" })
      .eq("id", task!.id);
    const { count } = await db
      .from("task_events")
      .select("*", { count: "exact", head: true })
      .eq("task_id", task!.id);
    expect(count).toBe(5);
  });

  it("weight e status inválidos são rejeitados pelo banco", async () => {
    const badWeight = await db
      .from("tasks")
      .insert({ title: "x", weight: 4 as 1 });
    expect(badWeight.error?.code).toBe("23514");
    const badStatus = await db
      .from("tasks")
      .insert({ title: "x", status: "blocked" as "todo" });
    expect(badStatus.error?.code).toBe("23514");
  });

  it("segunda sessão aberta do mesmo usuário viola work_sessions_one_open", async () => {
    const p1 = await newProject({ name: "Sessão 1" });
    const p2 = await newProject({ name: "Sessão 2" });

    const first = await db
      .from("work_sessions")
      .insert({ project_id: p1.id })
      .select()
      .single();
    expect(first.error).toBeNull();

    const second = await db.from("work_sessions").insert({ project_id: p2.id });
    expect(second.error?.code).toBe("23505");

    // encerrada a primeira, outra pode abrir
    await db
      .from("work_sessions")
      .update({ ended_at: new Date().toISOString() })
      .eq("id", first.data!.id);
    const third = await db.from("work_sessions").insert({ project_id: p2.id });
    expect(third.error).toBeNull();
  });

  it("search_all('referencia') acha tarefa \"Buscar referências\"", async () => {
    const { data: task, error } = await db
      .from("tasks")
      .insert({ title: "Buscar referências" })
      .select()
      .single();
    expect(error).toBeNull();

    const { data, error: rpcError } = await db.rpc("search_all", {
      q: "referencia",
    });
    expect(rpcError).toBeNull();
    expect(data).toContainEqual(
      expect.objectContaining({
        kind: "task",
        id: task!.id,
        title: "Buscar referências",
      }),
    );
  });

  it("search_all('referência') acha tarefa \"Buscar referências\"", async () => {
    const { data: task, error } = await db
      .from("tasks")
      .insert({ title: "Buscar referências" })
      .select()
      .single();
    expect(error).toBeNull();

    const { data, error: rpcError } = await db.rpc("search_all", {
      q: "referência",
    });
    expect(rpcError).toBeNull();
    expect(data).toContainEqual(
      expect.objectContaining({ kind: "task", id: task!.id }),
    );
  });

  it("similar_projects ignora projeto com ai_disabled", async () => {
    const { data: category } = await db
      .from("categories")
      .insert({ name: "Freelas", color: "#336699" })
      .select()
      .single();
    const visible = await newProject({
      name: "Site da padaria",
      category_id: category!.id,
    });
    const hidden = await newProject({
      name: "Site da confeitaria",
      category_id: category!.id,
      ai_disabled: true,
    });
    const byText = await newProject({
      name: "Loja virtual de padaria artesanal",
    });

    const { data, error } = await db.rpc("similar_projects", {
      q: "site para padaria",
      category: category!.id,
      lim: 3,
    });
    expect(error).toBeNull();
    const ids = data!.map((p) => p.id);
    expect(ids).toContain(visible.id);
    expect(ids).toContain(byText.id);
    expect(ids).not.toContain(hidden.id);
    // mesma categoria vem antes da busca textual
    expect(ids.indexOf(visible.id)).toBeLessThan(ids.indexOf(byText.id));
  });
});
