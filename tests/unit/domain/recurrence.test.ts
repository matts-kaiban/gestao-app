import { describe, expect, it } from "vitest";
import { isDueOn, type Completion } from "@/lib/domain/recurrence";
import type { DomainTask, Recurrence } from "@/lib/domain/types";

function rec(recurrence: Recurrence | null, over: Partial<DomainTask> = {}): DomainTask {
  return {
    id: "r1",
    projectId: null,
    stageId: null,
    title: "Recorrente",
    weight: 1,
    status: "todo",
    position: 1,
    dueDate: null,
    recurrence,
    completedAt: null,
    ...over,
  };
}

const done = (date: string, taskId = "r1"): Completion => ({ taskId, date });

describe("isDueOn", () => {
  it("daily vence todo dia e some depois de concluída no dia", () => {
    const t = rec({ type: "daily" });
    expect(isDueOn(t, "2026-11-04", [])).toBe(true);
    expect(isDueOn(t, "2026-11-04", [done("2026-11-04")])).toBe(false);
  });

  it("daily concluída em 06 não vence em 06, mas vence em 07", () => {
    const t = rec({ type: "daily" });
    const c = [done("2026-11-06")];
    expect(isDueOn(t, "2026-11-06", c)).toBe(false);
    expect(isDueOn(t, "2026-11-07", c)).toBe(true);
  });

  it("conclusão de outra tarefa não afeta", () => {
    const t = rec({ type: "daily" });
    expect(isDueOn(t, "2026-11-04", [done("2026-11-04", "outra")])).toBe(true);
  });

  it("weekdays [1,3] vence segunda e quarta, mas não terça", () => {
    const t = rec({ type: "weekdays", days: [1, 3] });
    expect(isDueOn(t, "2026-11-02", [])).toBe(true); // segunda
    expect(isDueOn(t, "2026-11-03", [])).toBe(false); // terça
    expect(isDueOn(t, "2026-11-04", [])).toBe(true); // quarta
  });

  it("weekdays trata domingo como 7", () => {
    const t = rec({ type: "weekdays", days: [7] });
    expect(isDueOn(t, "2026-11-08", [])).toBe(true);
    expect(isDueOn(t, "2026-11-02", [])).toBe(false);
  });

  it("timesPerWeek 3 vence até haver 3 conclusões na semana, depois para", () => {
    const t = rec({ type: "timesPerWeek", times: 3 });
    expect(isDueOn(t, "2026-11-04", [])).toBe(true);
    expect(isDueOn(t, "2026-11-04", [done("2026-11-02"), done("2026-11-03")])).toBe(true);
    const three = [done("2026-11-02"), done("2026-11-03"), done("2026-11-04")];
    expect(isDueOn(t, "2026-11-05", three)).toBe(false);
    expect(isDueOn(t, "2026-11-08", three)).toBe(false);
  });

  it("timesPerWeek não vence no dia em que já foi concluída", () => {
    const t = rec({ type: "timesPerWeek", times: 3 });
    expect(isDueOn(t, "2026-11-04", [done("2026-11-04")])).toBe(false);
  });

  it("a contagem do timesPerWeek reinicia na segunda", () => {
    const t = rec({ type: "timesPerWeek", times: 3 });
    const three = [done("2026-11-02"), done("2026-11-03"), done("2026-11-04")];
    expect(isDueOn(t, "2026-11-08", three)).toBe(false); // domingo
    expect(isDueOn(t, "2026-11-09", three)).toBe(true); // segunda seguinte
  });

  it("recorrente com status done nunca vence", () => {
    const t = rec({ type: "daily" }, { status: "done" });
    expect(isDueOn(t, "2026-11-04", [])).toBe(false);
  });

  it("não recorrente: vence se aberta e dueDate <= data", () => {
    const t = rec(null, { dueDate: "2026-11-04" });
    expect(isDueOn(t, "2026-11-03", [])).toBe(false);
    expect(isDueOn(t, "2026-11-04", [])).toBe(true);
    expect(isDueOn(t, "2026-11-05", [])).toBe(true);
    expect(isDueOn(rec(null), "2026-11-05", [])).toBe(false);
    expect(isDueOn({ ...t, status: "done" }, "2026-11-05", [])).toBe(false);
  });
});
