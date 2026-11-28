import { describe, expect, it } from "vitest";
import {
  parseRecurrence,
  toDomainStage,
  toDomainTask,
  type StageRow,
  type TaskRow,
} from "@/lib/data/mappers";

function taskRow(overrides: Partial<TaskRow> = {}): TaskRow {
  return {
    id: "t1",
    user_id: "u1",
    project_id: "p1",
    stage_id: "s1",
    title: "Escrever o roteiro",
    description_json: null,
    description_text: null,
    weight: 2,
    status: "todo",
    position: 4,
    due_date: null,
    waiting_on: null,
    recurrence: null,
    origin: "user",
    ai_suggestion_id: null,
    created_at: "2026-11-01T12:00:00+00:00",
    completed_at: null,
    ...overrides,
  };
}

describe("toDomainTask", () => {
  it("toDomainTask converte recurrence jsonb e datas", () => {
    const task = toDomainTask(
      taskRow({
        weight: 3,
        status: "done",
        due_date: "2026-11-06",
        completed_at: "2026-11-07T01:30:00+00:00",
        recurrence: { type: "weekdays", days: [5, 1, 3, 1] },
      }),
    );
    expect(task).toEqual({
      id: "t1",
      projectId: "p1",
      stageId: "s1",
      title: "Escrever o roteiro",
      weight: 3,
      status: "done",
      position: 4,
      dueDate: "2026-11-06",
      recurrence: { type: "weekdays", days: [1, 3, 5] },
      completedAt: "2026-11-07T01:30:00.000Z",
    });
  });

  it("aceita recurrence nula, diária e vezes por semana (inclusive em texto JSON)", () => {
    expect(toDomainTask(taskRow()).recurrence).toBeNull();
    expect(
      toDomainTask(taskRow({ recurrence: { type: "daily" } })).recurrence,
    ).toEqual({
      type: "daily",
    });
    expect(
      toDomainTask(taskRow({ recurrence: '{"type":"timesPerWeek","times":3}' }))
        .recurrence,
    ).toEqual({ type: "timesPerWeek", times: 3 });
  });

  it("tarefa avulsa e sem datas fica com nulos", () => {
    const task = toDomainTask(taskRow({ project_id: null, stage_id: null }));
    expect(task.projectId).toBeNull();
    expect(task.stageId).toBeNull();
    expect(task.dueDate).toBeNull();
    expect(task.completedAt).toBeNull();
  });

  it("due_date com hora vira só YYYY-MM-DD", () => {
    expect(
      toDomainTask(taskRow({ due_date: "2026-11-06T00:00:00" })).dueDate,
    ).toBe("2026-11-06");
  });

  it("rejeita peso, status e recorrência inválidos", () => {
    expect(() => toDomainTask(taskRow({ weight: 4 }))).toThrow(/peso/i);
    expect(() => toDomainTask(taskRow({ status: "blocked" }))).toThrow(
      /status/i,
    );
    expect(() =>
      toDomainTask(taskRow({ recurrence: { type: "weekdays", days: [] } })),
    ).toThrow(/recorr/i);
    expect(() => parseRecurrence({ type: "monthly" })).toThrow(/recorr/i);
    expect(() => parseRecurrence({ type: "timesPerWeek", times: 0 })).toThrow(
      /recorr/i,
    );
    expect(() => parseRecurrence({ type: "weekdays", days: [8] })).toThrow(
      /recorr/i,
    );
  });
});

describe("toDomainStage", () => {
  it("converte a etapa", () => {
    const row: StageRow = {
      id: "s1",
      user_id: "u1",
      project_id: "p1",
      name: "Pesquisa",
      position: 2,
      est_weeks: 1.5,
      est_start: null,
      est_end: null,
      kind: "stage",
    };
    expect(toDomainStage(row)).toEqual({
      id: "s1",
      projectId: "p1",
      name: "Pesquisa",
      position: 2,
      estWeeks: 1.5,
    });
  });
});
