import { describe, expect, it } from "vitest";
import {
  formatShortDate,
  formatWeeks,
  normalizeSearch,
  progressSegments,
  remainingWeeks,
  stageState,
} from "@/lib/domain/project-summary";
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

function stage(id: string, estWeeks: number | null): DomainStage {
  return { id, projectId: "p1", name: id, position: 0, estWeeks };
}

describe("stageState", () => {
  it("etapa vazia ou só com tarefas a fazer = não iniciada", () => {
    expect(stageState("s1", [])).toBe("todo");
    expect(stageState("s1", [task(), task()])).toBe("todo");
  });

  it("alguma feita ou fazendo = em andamento", () => {
    expect(stageState("s1", [task({ status: "done" }), task()])).toBe("doing");
    expect(stageState("s1", [task({ status: "doing" })])).toBe("doing");
  });

  it("todas as finitas feitas = feita (rotinas não contam)", () => {
    const tasks = [
      task({ status: "done" }),
      task({ recurrence: { type: "daily" } }),
      task({ stageId: "s2" }),
    ];
    expect(stageState("s1", tasks)).toBe("done");
  });
});

describe("progressSegments", () => {
  it("soma o peso das finitas por situação", () => {
    const tasks = [
      task({ weight: 3, status: "done" }),
      task({ weight: 2, status: "doing" }),
      task({ weight: 1 }),
      task({ weight: 3, recurrence: { type: "daily" } }),
    ];
    expect(progressSegments(tasks)).toEqual({ done: 3, doing: 2, todo: 1 });
  });
});

describe("remainingWeeks", () => {
  it("null quando nenhuma etapa tem estimativa", () => {
    expect(remainingWeeks([stage("s1", null)], [task()])).toBeNull();
  });

  it("ignora etapas concluídas e proporciona as em andamento", () => {
    const tasks = [
      task({ stageId: "a", status: "done" }),
      task({ stageId: "b", weight: 1, status: "done" }),
      task({ stageId: "b", weight: 1 }),
    ];
    const stages = [stage("a", 3), stage("b", 2), stage("c", 1)];
    // a: concluída (0); b: metade de 2 (1); c: sem tarefas, inteira (1).
    expect(remainingWeeks(stages, tasks)).toBe(2);
  });

  it("null quando só as etapas concluídas tinham estimativa", () => {
    const tasks = [task({ stageId: "a", status: "done" })];
    expect(remainingWeeks([stage("a", 2)], tasks)).toBeNull();
  });
});

describe("formatos", () => {
  it("formatWeeks", () => {
    expect(formatWeeks(0.2)).toBe("menos de 1 semana");
    expect(formatWeeks(1.2)).toBe("~1 semana");
    expect(formatWeeks(2.4)).toBe("~2 semanas");
  });

  it("formatShortDate", () => {
    expect(formatShortDate("2026-11-14")).toBe("14 nov");
    expect(formatShortDate("2026-11-14", { withYear: true })).toBe(
      "14 nov 2026",
    );
    expect(formatShortDate("2027-01-05", { currentYear: 2026 })).toBe(
      "5 jan 2027",
    );
    expect(formatShortDate("2026-01-05", { currentYear: 2026 })).toBe("5 jan");
  });

  it("normalizeSearch tira acento e caixa", () => {
    expect(normalizeSearch("  Configuração ")).toBe("configuracao");
  });
});
