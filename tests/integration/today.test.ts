import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildToday } from "@/lib/domain/today";
import {
  completeTask,
  fetchTodayInput,
  hideProjectToday,
  listNextTasks,
  undoCompleteTask,
  unhideProjectToday,
} from "@/lib/data/today";
import { listOpenTasks } from "@/lib/data/open-tasks";
import {
  createProject,
  createProjectFromStructure,
  updateProject,
} from "@/lib/data/projects";
import { createTask, getTaskDetail } from "@/lib/data/tasks";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

const TODAY = "2026-11-06"; // sexta-feira
const MONDAY = "2026-11-02";

async function completions(sb: TestClient, taskId: string) {
  const { data, error } = await sb
    .from("task_completions")
    .select("date")
    .eq("task_id", taskId)
    .order("date");
  if (error) throw error;
  return data.map((r) => r.date);
}

describe.skipIf(!hasTestEnv)("Hoje e recorrência (camada de dados)", () => {
  let sb: TestClient;
  let other: TestClient;

  beforeAll(async () => {
    ({ client: sb } = await createTestUser());
    ({ client: other } = await createTestUser());
  });

  afterAll(async () => {
    await deleteTestUsers();
  });

  it("completeTask em recorrente timesPerWeek 3 cria task_completion e não muda status", async () => {
    const task = await createTask(sb, {
      title: "Ver videoaula DS Itaú",
      recurrence: { type: "timesPerWeek", times: 3 },
    });

    await completeTask(sb, task, TODAY);

    expect(await completions(sb, task.id)).toEqual([TODAY]);
    const after = await getTaskDetail(sb, task.id);
    expect(after.status).toBe("todo");
    expect(after.completedAt).toBeNull();
  });

  it("concluir duas vezes no mesmo dia é um no-op (23505 vira sucesso)", async () => {
    const task = await createTask(sb, {
      title: "Alongar",
      recurrence: { type: "daily" },
    });
    await completeTask(sb, task, TODAY);
    await expect(completeTask(sb, task, TODAY)).resolves.toBeUndefined();
    expect(await completions(sb, task.id)).toEqual([TODAY]);
  });

  it("completeTask em tarefa comum marca done com completed_at, e desfazer volta ao status anterior", async () => {
    const task = await createTask(sb, {
      title: "Enviar proposta",
      dueDate: TODAY,
      status: "doing",
    });
    await completeTask(sb, task, TODAY);
    const done = await getTaskDetail(sb, task.id);
    expect(done.status).toBe("done");
    expect(done.completedAt).not.toBeNull();

    await undoCompleteTask(sb, task, TODAY);
    const back = await getTaskDetail(sb, task.id);
    expect(back.status).toBe("doing");
    expect(back.completedAt).toBeNull();
  });

  it("desfazer a conclusão de recorrente apaga só a linha daquele dia", async () => {
    const task = await createTask(sb, {
      title: "Estudar inglês",
      recurrence: { type: "timesPerWeek", times: 3 },
    });
    await completeTask(sb, task, MONDAY);
    await completeTask(sb, task, TODAY);
    const sibling = await createTask(sb, {
      title: "Outra recorrente",
      recurrence: { type: "daily" },
    });
    await completeTask(sb, sibling, TODAY);

    await undoCompleteTask(sb, task, TODAY);

    expect(await completions(sb, task.id)).toEqual([MONDAY]);
    expect(await completions(sb, sibling.id)).toEqual([TODAY]);
  });

  it("hideProjectToday esconde só naquele dia, é idempotente e desfaz", async () => {
    const projectId = await createProject(sb, { name: "App Hoje não" });

    await hideProjectToday(sb, projectId, TODAY);
    await hideProjectToday(sb, projectId, TODAY);
    let input = await fetchTodayInput(sb, TODAY);
    expect(input.hiddenProjectIds).toContain(projectId);
    expect(
      buildToday(input).some((i) => i.kind === "project" && i.projectId === projectId),
    ).toBe(false);

    // No dia seguinte ele volta.
    input = await fetchTodayInput(sb, "2026-11-07");
    expect(
      buildToday(input).some((i) => i.kind === "project" && i.projectId === projectId),
    ).toBe(true);

    await unhideProjectToday(sb, projectId, TODAY);
    input = await fetchTodayInput(sb, TODAY);
    expect(input.hiddenProjectIds).not.toContain(projectId);
  });

  it("fetchTodayInput monta as seções na ordem e deixa de fora tarefa sem data", async () => {
    const projectId = await createProject(sb, { name: "Ordem do Hoje" });
    const overdue = await createTask(sb, { title: "Atrasada", projectId, dueDate: "2026-11-03" });
    const due = await createTask(sb, { title: "De hoje", projectId, dueDate: TODAY });
    await createTask(sb, { title: "Sem data", projectId });
    await createTask(sb, { title: "Futura", projectId, dueDate: "2026-11-20" });
    const done = await createTask(sb, { title: "Feita", projectId, dueDate: TODAY, status: "done" });
    const rec = await createTask(sb, { title: "Hábito", recurrence: { type: "daily" } });

    const items = buildToday(await fetchTodayInput(sb, TODAY));
    const titles = items.flatMap((i) => (i.kind === "project" ? [] : [i.task.title]));

    expect(titles).toContain("Atrasada");
    expect(titles).not.toContain("Sem data");
    expect(titles).not.toContain("Futura");
    expect(titles).not.toContain(done.title);
    expect(titles.indexOf("Atrasada")).toBeLessThan(titles.indexOf("De hoje"));
    expect(titles.indexOf("De hoje")).toBeLessThan(titles.indexOf("Hábito"));
    const byId = new Map(
      items.flatMap((i) => (i.kind === "project" ? [] : [[i.task.id, i] as const])),
    );
    expect(byId.get(overdue.id)).toMatchObject({ kind: "task", overdue: true });
    expect(byId.get(due.id)).toMatchObject({ kind: "task", overdue: false });
    expect(byId.get(rec.id)).toMatchObject({ kind: "recurring" });
  });

  it("tarefas de projeto arquivado ou concluído não aparecem no Hoje nem em Todas; pausado e sem projeto aparecem", async () => {
    const mk = async (name: string, status?: "paused" | "archived" | "done") => {
      const id = await createProject(sb, { name });
      if (status) await updateProject(sb, id, { status });
      return id;
    };
    const archived = await mk("Arquivado", "archived");
    const finished = await mk("Concluído", "done");
    const paused = await mk("Pausado", "paused");
    const active = await mk("Ativo");
    const late = "2026-11-01";
    await createTask(sb, { title: "venc arquivado", projectId: archived, dueDate: late });
    await createTask(sb, { title: "venc concluído", projectId: finished, dueDate: late });
    await createTask(sb, { title: "venc pausado", projectId: paused, dueDate: late });
    await createTask(sb, { title: "venc ativo", projectId: active, dueDate: late });
    await createTask(sb, { title: "venc avulsa", dueDate: late });
    await createTask(sb, { title: "hábito arquivado", projectId: archived, recurrence: { type: "daily" } });
    await createTask(sb, { title: "sem data arquivado", projectId: archived });
    await createTask(sb, { title: "sem data pausado", projectId: paused });
    await createTask(sb, { title: "sem data avulsa" });
    await createTask(sb, { title: "futura arquivado", projectId: archived, dueDate: "2026-11-20" });

    const hoje = (await fetchTodayInput(sb, TODAY)).tasks.map((t) => t.title);
    expect(hoje).toEqual(
      expect.arrayContaining(["venc pausado", "venc ativo", "venc avulsa"]),
    );
    expect(hoje).not.toContain("venc arquivado");
    expect(hoje).not.toContain("venc concluído");
    expect(hoje).not.toContain("hábito arquivado");

    const todas = (await listOpenTasks(sb, TODAY)).map((t) => t.title);
    expect(todas).toEqual(
      expect.arrayContaining(["sem data pausado", "sem data avulsa"]),
    );
    expect(todas).not.toContain("sem data arquivado");
    expect(todas).not.toContain("futura arquivado");
    expect(
      (await listOpenTasks(sb, TODAY)).find((t) => t.title === "sem data pausado")
        ?.projectName,
    ).toBe("Pausado");
  });

  it("desfazer usa o dia carimbado na ação, não o dia atual", async () => {
    const task = await createTask(sb, {
      title: "Virou o dia",
      recurrence: { type: "daily" },
    });
    // Concluída às 23h59 (dia 06) e de novo depois da meia-noite (dia 07).
    await completeTask(sb, task, "2026-11-06");
    await completeTask(sb, task, "2026-11-07");
    await undoCompleteTask(sb, task, "2026-11-06");
    expect(await completions(sb, task.id)).toEqual(["2026-11-07"]);
  });

  it("fetchTodayInput não traz dados de outro usuário nem campos que a IA/Hoje não usam", async () => {
    const theirProject = await createProject(other, { name: "Projeto alheio" });
    const theirTask = await createTask(other, {
      title: "Tarefa alheia",
      projectId: theirProject,
      dueDate: TODAY,
    });
    const theirHabit = await createTask(other, {
      title: "Hábito alheio",
      recurrence: { type: "daily" },
    });
    await completeTask(other, theirHabit, TODAY);
    await hideProjectToday(other, theirProject, TODAY);
    const mine = await createTask(sb, {
      title: "Minha tarefa com nota",
      dueDate: TODAY,
    });

    const input = await fetchTodayInput(sb, TODAY);

    expect(input.tasks.map((t) => t.id)).not.toContain(theirTask.id);
    expect(input.tasks.map((t) => t.id)).not.toContain(theirHabit.id);
    expect(input.projects.map((p) => p.id)).not.toContain(theirProject);
    expect(input.completions.map((c) => c.taskId)).not.toContain(theirHabit.id);
    expect(input.hiddenProjectIds).not.toContain(theirProject);
    // Só os campos do domínio (nada de descrição, observação de espera, origem...).
    const task = input.tasks.find((t) => t.id === mine.id)!;
    expect(Object.keys(task).sort()).toEqual(
      [
        "completedAt",
        "dueDate",
        "id",
        "position",
        "projectId",
        "recurrence",
        "stageId",
        "status",
        "title",
        "weight",
      ].sort(),
    );
    expect(Object.keys(input.projects[0]).sort()).toEqual(["id", "name", "status"]);
  });

  it("listNextTasks devolve a próxima tarefa de cada projeto ativo", async () => {
    const projectId = await createProjectFromStructure(
      sb,
      {
        name: "Próxima tarefa",
        stages: [
          { name: "E1", tasks: [{ title: "primeira", weight: 1 }, { title: "segunda", weight: 1 }] },
        ],
      },
      "user",
    );
    const next = await listNextTasks(sb);
    expect(next[projectId]?.title).toBe("primeira");
  });
});
