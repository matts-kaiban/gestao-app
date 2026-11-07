import { describe, expect, it } from "vitest";
import {
  filterOpenTasks,
  groupByDueDate,
  type OpenTask,
} from "@/lib/domain/all-tasks";
import { dayLabel, shortDate } from "@/lib/domain/dates";
import { weekProgress } from "@/lib/domain/recurrence";
import type { DomainTask } from "@/lib/domain/types";

function open(over: Partial<OpenTask> & { id: string }): OpenTask {
  return {
    projectId: null,
    stageId: null,
    title: over.id,
    weight: 1,
    status: "todo",
    position: 0,
    dueDate: null,
    recurrence: null,
    completedAt: null,
    projectName: null,
    categoryId: null,
    tags: [],
    ...over,
  };
}

describe("filterOpenTasks", () => {
  const tasks = [
    open({ id: "a", projectId: "p1", categoryId: "c1", tags: [{ id: "t1", name: "x", color: null }] }),
    open({ id: "b", projectId: "p2", categoryId: "c1" }),
    open({ id: "c", projectId: null }),
  ];

  it("sem filtros devolve tudo", () => {
    expect(filterOpenTasks(tasks, {}).map((t) => t.id)).toEqual(["a", "b", "c"]);
  });

  it("filtra por projeto, categoria e etiqueta (E entre eles)", () => {
    expect(filterOpenTasks(tasks, { projectId: "p2" }).map((t) => t.id)).toEqual(["b"]);
    expect(filterOpenTasks(tasks, { categoryId: "c1" }).map((t) => t.id)).toEqual(["a", "b"]);
    expect(filterOpenTasks(tasks, { tagId: "t1" }).map((t) => t.id)).toEqual(["a"]);
    expect(filterOpenTasks(tasks, { categoryId: "c1", projectId: "p1" }).map((t) => t.id)).toEqual(["a"]);
  });
});

describe("groupByDueDate", () => {
  it("agrupa por data em ordem crescente e mantém a posição dentro do dia", () => {
    const groups = groupByDueDate([
      open({ id: "late", dueDate: "2026-11-10", position: 0 }),
      open({ id: "b", dueDate: "2026-11-08", position: 2 }),
      open({ id: "a", dueDate: "2026-11-08", position: 1 }),
    ]);
    expect(groups.map((g) => [g.date, g.tasks.map((t) => t.id)])).toEqual([
      ["2026-11-08", ["a", "b"]],
      ["2026-11-10", ["late"]],
    ]);
  });
});

describe("rótulos de data (pt-BR)", () => {
  it("dayLabel: Hoje, Amanhã ou dia da semana por extenso", () => {
    expect(dayLabel("2026-11-06", "2026-11-06")).toBe("Hoje");
    expect(dayLabel("2026-11-07", "2026-11-06")).toBe("Amanhã");
    expect(dayLabel("2026-11-09", "2026-11-06")).toBe("segunda-feira, 9 de novembro");
  });

  it("shortDate: dia e mês abreviado", () => {
    expect(shortDate("2026-11-03")).toBe("3 de nov.");
  });
});

describe("weekProgress", () => {
  const task = (recurrence: DomainTask["recurrence"]): DomainTask => ({
    id: "t",
    projectId: null,
    stageId: null,
    title: "t",
    weight: 1,
    status: "todo",
    position: 0,
    dueDate: null,
    recurrence,
    completedAt: null,
  });

  it("timesPerWeek conta só as conclusões da semana (seg-dom)", () => {
    const completions = [
      { taskId: "t", date: "2026-11-02" }, // segunda
      { taskId: "t", date: "2026-11-05" },
      { taskId: "t", date: "2026-11-01" }, // domingo anterior
      { taskId: "outra", date: "2026-11-03" },
    ];
    expect(weekProgress(task({ type: "timesPerWeek", times: 3 }), completions, "2026-11-06")).toEqual({
      done: 2,
      times: 3,
    });
  });

  it("outras regras não têm progresso semanal", () => {
    expect(weekProgress(task({ type: "daily" }), [], "2026-11-06")).toBeNull();
    expect(weekProgress(task(null), [], "2026-11-06")).toBeNull();
  });
});
