import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inferSuggestedType } from "@/lib/data/inbox";
import { getPreferences, savePreferences } from "@/lib/data/settings";
import { getWorkspaceData, upsertWeeklyFocus } from "@/lib/data/workspace";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

// 0011: tabelas e colunas do visual novo.
describe.skipIf(!hasTestEnv)("visual novo (0011)", () => {
  let a: { client: TestClient; userId: string };
  let b: { client: TestClient; userId: string };

  beforeAll(async () => {
    a = await createTestUser();
    b = await createTestUser();
  });

  afterAll(async () => {
    await deleteTestUsers();
  });

  async function projectWithStage(db: TestClient, name: string) {
    const { data: project, error } = await db
      .from("projects")
      .insert({ name, icon: "language" })
      .select()
      .single();
    if (error) throw error;
    const { data: stage, error: stageError } = await db
      .from("stages")
      .insert({ project_id: project.id, name: "Lançamento", kind: "milestone" })
      .select()
      .single();
    if (stageError) throw stageError;
    return { project, stage };
  }

  it("projeto guarda o ícone e recusa nome inválido", async () => {
    const { project } = await projectWithStage(a.client, "Site pessoal");
    expect(project.icon).toBe("language");

    const bad = await a.client
      .from("projects")
      .insert({ name: "X", icon: "<svg>" });
    expect(bad.error?.code).toBe("23514");
  });

  it("etapa pode ser marco; padrão é stage; outro valor é recusado", async () => {
    const { project, stage } = await projectWithStage(a.client, "Portfolio");
    expect(stage.kind).toBe("milestone");

    const plain = await a.client
      .from("stages")
      .insert({ project_id: project.id, name: "Discovery" })
      .select()
      .single();
    expect(plain.data?.kind).toBe("stage");

    const bad = await a.client
      .from("stages")
      .insert({ project_id: project.id, name: "?", kind: "epic" });
    expect(bad.error?.code).toBe("23514");
  });

  it("item da caixa aceita suggested_type válido", async () => {
    const ok = await a.client
      .from("inbox_items")
      .insert({ text: "Montar um portfolio novo", suggested_type: "project" })
      .select()
      .single();
    expect(ok.error).toBeNull();
    expect(ok.data?.suggested_type).toBe("project");

    const bad = await a.client
      .from("inbox_items")
      .insert({ text: "x", suggested_type: "idea" });
    expect(bad.error?.code).toBe("23514");
  });

  it("foco da semana: um por semana, troca com upsert, B não vê", async () => {
    const one = await projectWithStage(a.client, "Gestão App");
    const two = await projectWithStage(a.client, "Estudos");

    const first = await a.client
      .from("weekly_focus")
      .insert({
        week_start: "2026-11-09",
        project_id: one.project.id,
        stage_id: one.stage.id,
      })
      .select()
      .single();
    expect(first.error).toBeNull();
    expect(first.data?.user_id).toBe(a.userId);

    const dup = await a.client.from("weekly_focus").insert({
      week_start: "2026-11-09",
      project_id: two.project.id,
    });
    expect(dup.error?.code).toBe("23505");

    const changed = await a.client
      .from("weekly_focus")
      .upsert({
        week_start: "2026-11-09",
        project_id: two.project.id,
        stage_id: null,
      })
      .select()
      .single();
    expect(changed.error).toBeNull();
    expect(changed.data?.project_id).toBe(two.project.id);

    const fromB = await b.client.from("weekly_focus").select("*");
    expect(fromB.data).toHaveLength(0);
  });

  it("foco da semana recusa etapa de outro projeto e projeto de outro usuário", async () => {
    const one = await projectWithStage(a.client, "P1");
    const two = await projectWithStage(a.client, "P2");

    const wrongStage = await a.client.from("weekly_focus").insert({
      week_start: "2026-11-16",
      project_id: one.project.id,
      stage_id: two.stage.id,
    });
    expect(wrongStage.error?.code).toBe("23503");

    const foreign = await b.client.from("weekly_focus").insert({
      week_start: "2026-11-16",
      project_id: one.project.id,
    });
    expect(foreign.error?.code).toBe("23503");
  });

  it("apagar o projeto apaga o foco; apagar a etapa só limpa stage_id", async () => {
    const p = await projectWithStage(a.client, "Temporário");
    await a.client.from("weekly_focus").insert({
      week_start: "2026-11-23",
      project_id: p.project.id,
      stage_id: p.stage.id,
    });

    await a.client.from("stages").delete().eq("id", p.stage.id);
    const afterStage = await a.client
      .from("weekly_focus")
      .select("project_id, stage_id")
      .eq("week_start", "2026-11-23")
      .single();
    expect(afterStage.data).toEqual({
      project_id: p.project.id,
      stage_id: null,
    });

    await a.client.from("projects").delete().eq("id", p.project.id);
    const afterProject = await a.client
      .from("weekly_focus")
      .select("*")
      .eq("week_start", "2026-11-23");
    expect(afterProject.data).toHaveLength(0);
  });

  it("notificações: dedupe por usuário, marcar como lida, B não vê nem altera", async () => {
    const p = await projectWithStage(a.client, "Com prazo");

    const created = await a.client
      .from("notifications")
      .insert({
        type: "milestone",
        title: "Lançamento amanhã",
        project_id: p.project.id,
        stage_id: p.stage.id,
        dedupe_key: `milestone:${p.stage.id}:2026-11-12`,
      })
      .select()
      .single();
    expect(created.error).toBeNull();
    expect(created.data?.read_at).toBeNull();

    const dup = await a.client.from("notifications").insert({
      type: "milestone",
      title: "Lançamento amanhã",
      dedupe_key: `milestone:${p.stage.id}:2026-11-12`,
    });
    expect(dup.error?.code).toBe("23505");

    const badType = await a.client
      .from("notifications")
      .insert({ type: "spam", title: "x" });
    expect(badType.error?.code).toBe("23514");

    const read = await a.client
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", created.data!.id)
      .select()
      .single();
    expect(read.data?.read_at).not.toBeNull();

    const fromB = await b.client
      .from("notifications")
      .update({ title: "invadido" })
      .eq("id", created.data!.id)
      .select();
    expect(fromB.data).toHaveLength(0);

    const foreign = await b.client.from("notifications").insert({
      type: "deadline",
      title: "x",
      project_id: p.project.id,
    });
    expect(foreign.error?.code).toBe("23503");
  });

  it("notificação some junto com o item da caixa", async () => {
    const { data: item } = await a.client
      .from("inbox_items")
      .insert({ text: "Ideia parada" })
      .select()
      .single();
    const { data: n } = await a.client
      .from("notifications")
      .insert({
        type: "stale_inbox",
        title: "Item parado há 3 dias",
        inbox_item_id: item!.id,
      })
      .select()
      .single();

    await a.client.from("inbox_items").delete().eq("id", item!.id);
    const after = await a.client
      .from("notifications")
      .select("id")
      .eq("id", n!.id);
    expect(after.data).toHaveLength(0);
  });

  it("camada de dados: getWorkspaceData, upsertWeeklyFocus e preferências em settings", async () => {
    const p = await projectWithStage(a.client, "Projeto Workspace Real");
    await upsertWeeklyFocus(a.client, {
      weekStart: "2026-11-30",
      projectId: p.project.id,
      stageId: p.stage.id,
    });

    const ws = await getWorkspaceData(a.client, "2026-11-30");
    expect(ws.projects.some((pr) => pr.id === p.project.id)).toBe(true);
    expect(ws.stages.some((st) => st.id === p.stage.id)).toBe(true);
    expect(ws.weeklyFocus).toEqual({
      weekStart: "2026-11-30",
      projectId: p.project.id,
      stageId: p.stage.id,
    });

    const saved = await savePreferences(a.client, {
      defaultView: "Kanban",
      projectsPerDay: 5,
    });
    expect(saved.defaultView).toBe("Kanban");
    expect(saved.projectsPerDay).toBe(5);

    const loaded = await getPreferences(a.client);
    expect(loaded.defaultView).toBe("Kanban");
    expect(loaded.projectsPerDay).toBe(5);

    expect(
      inferSuggestedType({
        text: "Criar site institucional novo",
        suggested_type: null,
      }),
    ).toBe("project");
  });
});
