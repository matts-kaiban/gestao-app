import { describe, expect, it } from "vitest";
import { buildToday } from "@/lib/domain/today";
import type { DomainTask } from "@/lib/domain/types";

const TODAY = "2026-11-04"; // quarta

let n = 0;
function task(over: Partial<DomainTask> = {}): DomainTask {
  n += 1;
  return {
    id: `t${n}`,
    projectId: "p1",
    stageId: null,
    title: `Tarefa ${n}`,
    weight: 1,
    status: "todo",
    position: n,
    dueDate: null,
    recurrence: null,
    completedAt: null,
    ...over,
  };
}

const projects = [
  { id: "p1", name: "Site", status: "active" },
  { id: "p2", name: "Livro", status: "paused" },
  { id: "p3", name: "Casa", status: "active" },
];

function run(tasks: DomainTask[], hidden: string[] = [], completions = [] as { taskId: string; date: string }[]) {
  return buildToday({ tasks, projects, completions, hiddenProjectIds: hidden, today: TODAY });
}

describe("buildToday", () => {
  it("ordena atrasadas, de hoje, recorrentes e projetos", () => {
    const rec = task({ id: "rec", recurrence: { type: "daily" }, position: 1 });
    const hoje = task({ id: "hoje", dueDate: TODAY, position: 2 });
    const atrasadaB = task({ id: "atrB", dueDate: "2026-11-02", position: 3 });
    const atrasadaA = task({ id: "atrA", dueDate: "2026-11-01", position: 4 });
    const items = run([rec, hoje, atrasadaB, atrasadaA]);
    expect(items.map((i) => (i.kind === "project" ? `p:${i.projectId}` : i.task.id))).toEqual([
      "atrA",
      "atrB",
      "hoje",
      "rec",
      "p:p1",
      "p:p3",
    ]);
    expect(items[0]).toMatchObject({ kind: "task", overdue: true });
    expect(items[2]).toMatchObject({ kind: "task", overdue: false });
    expect(items[3]).toMatchObject({ kind: "recurring" });
    expect(items[4]).toMatchObject({ kind: "project", name: "Site" });
  });

  it("desempata atrasadas pela posição", () => {
    const a = task({ id: "a", dueDate: "2026-11-01", position: 5 });
    const b = task({ id: "b", dueDate: "2026-11-01", position: 2 });
    const items = run([a, b]);
    expect(items.slice(0, 2).map((i) => (i.kind === "task" ? i.task.id : ""))).toEqual(["b", "a"]);
  });

  it("omite tarefa não recorrente sem data", () => {
    const items = run([task({ id: "sem" })]);
    expect(items.some((i) => i.kind !== "project")).toBe(false);
  });

  it("omite projeto pausado e projeto oculto no dia", () => {
    const items = run([], ["p1"]);
    expect(items).toEqual([{ kind: "project", projectId: "p3", name: "Casa" }]);
  });

  it("tarefa concluída não aparece", () => {
    const items = run([
      task({ dueDate: "2026-11-01", status: "done" }),
      task({ dueDate: TODAY, status: "done" }),
      task({ recurrence: { type: "daily" }, status: "done" }),
    ]);
    expect(items.every((i) => i.kind === "project")).toBe(true);
  });

  it("recorrente já concluída hoje não aparece", () => {
    const rec = task({ id: "rec", recurrence: { type: "daily" } });
    const items = run([rec], [], [{ taskId: "rec", date: TODAY }]);
    expect(items.every((i) => i.kind === "project")).toBe(true);
  });
});
