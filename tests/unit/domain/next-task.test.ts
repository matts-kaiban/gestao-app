import { describe, expect, it } from "vitest";
import { currentStage, nextTask } from "@/lib/domain/next-task";
import type { DomainStage, DomainTask } from "@/lib/domain/types";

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

const stages: DomainStage[] = [
  { id: "s2", projectId: "p1", name: "Segunda", position: 2 },
  { id: "s1", projectId: "p1", name: "Primeira", position: 1 },
];

describe("currentStage", () => {
  it("pula a etapa 100% concluída", () => {
    const tasks = [
      task({ stageId: "s1", status: "done" }),
      task({ stageId: "s2", status: "todo" }),
    ];
    expect(currentStage(stages, tasks)?.id).toBe("s2");
  });

  it("escolhe a primeira por posição quando há tarefa aberta", () => {
    const tasks = [task({ stageId: "s2" }), task({ stageId: "s1" })];
    expect(currentStage(stages, tasks)?.id).toBe("s1");
  });

  it("retorna null quando tudo está concluído ou não há tarefas", () => {
    expect(currentStage(stages, [task({ stageId: "s1", status: "done" })])).toBeNull();
    expect(currentStage(stages, [])).toBeNull();
  });

  it("ignora tarefas recorrentes abertas", () => {
    const tasks = [task({ stageId: "s1", recurrence: { type: "daily" } })];
    expect(currentStage(stages, tasks)).toBeNull();
  });
});

describe("nextTask", () => {
  it("prefere a tarefa doing dentro da etapa atual", () => {
    const todo = task({ stageId: "s1", status: "todo", position: 1 });
    const doing = task({ stageId: "s1", status: "doing", position: 5 });
    expect(nextTask(stages, [todo, doing])?.id).toBe(doing.id);
  });

  it("sem doing, pega a todo de menor posição", () => {
    const late = task({ stageId: "s1", position: 9 });
    const early = task({ stageId: "s1", position: 2 });
    expect(nextTask(stages, [late, early])?.id).toBe(early.id);
  });

  it("respeita o override aberto", () => {
    const a = task({ stageId: "s1", status: "doing" });
    const other = task({ stageId: "s2", status: "todo" });
    expect(nextTask(stages, [a, other], other.id)?.id).toBe(other.id);
  });

  it("ignora o override já concluído", () => {
    const a = task({ stageId: "s1", status: "doing" });
    const done = task({ stageId: "s2", status: "done" });
    expect(nextTask(stages, [a, done], done.id)?.id).toBe(a.id);
  });

  it("ignora override inexistente e retorna null sem etapa atual", () => {
    expect(nextTask(stages, [], "nope")).toBeNull();
  });
});
