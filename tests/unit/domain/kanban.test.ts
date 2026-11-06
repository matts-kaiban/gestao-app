import { describe, expect, it } from "vitest";
import {
  KANBAN_COLUMNS,
  filterBoardTasks,
  groupByStatus,
  statusColumns,
  withStatus,
} from "@/lib/domain/kanban";
import type { DomainTask } from "@/lib/domain/types";

const task = (id: string, over: Partial<DomainTask> = {}): DomainTask => ({
  id,
  projectId: "p1",
  stageId: "s1",
  title: id,
  weight: 1,
  status: "todo",
  position: 0,
  dueDate: null,
  recurrence: null,
  completedAt: null,
  ...over,
});

describe("KANBAN_COLUMNS", () => {
  it("tem as três colunas fixas, na ordem", () => {
    expect(KANBAN_COLUMNS.map((c) => [c.status, c.label])).toEqual([
      ["todo", "A fazer"],
      ["doing", "Fazendo"],
      ["done", "Feito"],
    ]);
  });
});

describe("filterBoardTasks", () => {
  const tasks = [
    task("a", { projectId: "p1", stageId: "s1" }),
    task("b", { projectId: "p1", stageId: "s2" }),
    task("c", { projectId: "p2", stageId: null }),
    task("rec", { recurrence: { type: "daily" } }),
  ];

  it("tira as recorrentes (elas ficam em Hoje)", () => {
    expect(filterBoardTasks(tasks, {}).map((t) => t.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("filtra por projeto e por etapa", () => {
    expect(
      filterBoardTasks(tasks, { projectId: "p1" }).map((t) => t.id),
    ).toEqual(["a", "b"]);
    expect(filterBoardTasks(tasks, { stageId: "s2" }).map((t) => t.id)).toEqual(
      ["b"],
    );
    expect(filterBoardTasks(tasks, { projectId: "p2", stageId: "s1" })).toEqual(
      [],
    );
  });
});

describe("groupByStatus", () => {
  it("agrupa por status e ordena cada coluna por posição", () => {
    const grouped = groupByStatus([
      task("a", { status: "todo", position: 2 }),
      task("b", { status: "todo", position: 0 }),
      task("c", { status: "doing", position: 1 }),
      task("d", { status: "done", position: 0 }),
      task("e", { status: "todo", position: 1 }),
    ]);
    expect(grouped.todo.map((t) => t.id)).toEqual(["b", "e", "a"]);
    expect(grouped.doing.map((t) => t.id)).toEqual(["c"]);
    expect(grouped.done.map((t) => t.id)).toEqual(["d"]);
  });

  it("mantém a ordem de chegada quando a posição empata", () => {
    const grouped = groupByStatus([
      task("x", { position: 0, stageId: "s2" }),
      task("y", { position: 0, stageId: "s1" }),
    ]);
    expect(grouped.todo.map((t) => t.id)).toEqual(["x", "y"]);
  });

  it("devolve as três colunas mesmo vazias", () => {
    expect(groupByStatus([])).toEqual({ todo: [], doing: [], done: [] });
  });
});

describe("withStatus", () => {
  const now = new Date("2026-11-06T12:00:00.000Z");

  it("done grava a conclusão; sair de done limpa", () => {
    const [done] = withStatus([task("a")], "a", "done", now);
    expect(done).toMatchObject({
      status: "done",
      completedAt: "2026-11-06T12:00:00.000Z",
    });
    const [back] = withStatus([done], "a", "todo", now);
    expect(back).toMatchObject({ status: "todo", completedAt: null });
  });

  it("não mexe nas outras tarefas", () => {
    const other = task("b");
    expect(withStatus([task("a"), other], "a", "doing", now)[1]).toBe(other);
  });
});

describe("statusColumns", () => {
  it("vira ids por coluna", () => {
    expect(statusColumns([task("a", { status: "done" }), task("b")])).toEqual({
      todo: ["b"],
      doing: [],
      done: ["a"],
    });
  });
});
