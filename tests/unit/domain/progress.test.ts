import { describe, expect, it } from "vitest";
import { projectProgress, stageProgress } from "@/lib/domain/progress";
import type { DomainTask } from "@/lib/domain/types";

let n = 0;
function task(over: Partial<DomainTask> = {}): DomainTask {
  n += 1;
  return {
    id: `t${n}`,
    projectId: "p1",
    stageId: "s1",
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

describe("projectProgress", () => {
  it("é ponderado: leve feita, média aberta, pesada feita = 67", () => {
    const tasks = [
      task({ weight: 1, status: "done" }),
      task({ weight: 2, status: "todo" }),
      task({ weight: 3, status: "done" }),
    ];
    expect(projectProgress(tasks)).toBe(Math.round((4 / 6) * 100));
    expect(projectProgress(tasks)).toBe(67);
  });

  it("ignora tarefas recorrentes", () => {
    const tasks = [
      task({ weight: 1, status: "done" }),
      task({ weight: 3, status: "todo", recurrence: { type: "daily" } }),
    ];
    expect(projectProgress(tasks)).toBe(100);
  });

  it("lista vazia é 0, nunca NaN", () => {
    expect(projectProgress([])).toBe(0);
  });

  it("só recorrentes é 0", () => {
    const tasks = [task({ status: "done", recurrence: { type: "timesPerWeek", times: 3 } })];
    expect(projectProgress(tasks)).toBe(0);
  });
});

describe("stageProgress", () => {
  it("considera só as tarefas da etapa", () => {
    const tasks = [
      task({ stageId: "a", status: "done" }),
      task({ stageId: "a", status: "todo" }),
      task({ stageId: "b", status: "done" }),
    ];
    expect(stageProgress("a", tasks)).toBe(50);
    expect(stageProgress("b", tasks)).toBe(100);
    expect(stageProgress("c", tasks)).toBe(0);
  });
});
