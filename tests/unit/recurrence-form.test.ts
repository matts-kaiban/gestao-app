import { describe, expect, it } from "vitest";
import {
  formToRecurrence,
  recurrenceToForm,
  toggleWeekday,
  type RecurrenceForm,
} from "@/lib/domain/recurrence-form";
import type { Recurrence } from "@/lib/domain/types";

const form = (patch: Partial<RecurrenceForm>): RecurrenceForm => ({
  kind: "none",
  days: [],
  times: 3,
  ...patch,
});

describe("recurrenceToForm", () => {
  it("sem recorrência = nenhuma, com padrões para os outros modos", () => {
    expect(recurrenceToForm(null)).toEqual({ kind: "none", days: [], times: 3 });
  });

  it("cada regra vira o modo e os valores dela", () => {
    expect(recurrenceToForm({ type: "daily" })).toEqual(form({ kind: "daily" }));
    expect(recurrenceToForm({ type: "weekdays", days: [5, 1, 3] })).toEqual(
      form({ kind: "weekdays", days: [1, 3, 5] }),
    );
    expect(recurrenceToForm({ type: "timesPerWeek", times: 2 })).toEqual(
      form({ kind: "timesPerWeek", times: 2 }),
    );
  });
});

describe("formToRecurrence", () => {
  it("nenhuma = null; diária = daily", () => {
    expect(formToRecurrence(form({ kind: "none", days: [1] }))).toEqual({
      ok: true,
      recurrence: null,
    });
    expect(formToRecurrence(form({ kind: "daily", days: [2] }))).toEqual({
      ok: true,
      recurrence: { type: "daily" },
    });
  });

  it("dias da semana: ordena, tira repetidos e exige pelo menos um dia", () => {
    expect(formToRecurrence(form({ kind: "weekdays", days: [7, 1, 1] }))).toEqual(
      { ok: true, recurrence: { type: "weekdays", days: [1, 7] } },
    );
    expect(formToRecurrence(form({ kind: "weekdays", days: [] }))).toEqual({
      ok: false,
      error: "Escolha pelo menos um dia.",
    });
    expect(formToRecurrence(form({ kind: "weekdays", days: [0, 8] }))).toEqual({
      ok: false,
      error: "Escolha pelo menos um dia.",
    });
  });

  it("X vezes por semana: de 1 a 7", () => {
    expect(formToRecurrence(form({ kind: "timesPerWeek", times: 7 }))).toEqual({
      ok: true,
      recurrence: { type: "timesPerWeek", times: 7 },
    });
    for (const times of [0, 8, 2.5]) {
      expect(formToRecurrence(form({ kind: "timesPerWeek", times }))).toEqual({
        ok: false,
        error: "Escolha de 1 a 7 vezes por semana.",
      });
    }
  });

  it("ida e volta preserva a regra", () => {
    const rules: (Recurrence | null)[] = [
      null,
      { type: "daily" },
      { type: "weekdays", days: [1, 2, 3, 4, 5] },
      { type: "timesPerWeek", times: 4 },
    ];
    for (const rule of rules) {
      expect(formToRecurrence(recurrenceToForm(rule))).toEqual({
        ok: true,
        recurrence: rule,
      });
    }
  });
});

describe("toggleWeekday", () => {
  it("liga e desliga o dia mantendo a ordem seg..dom", () => {
    expect(toggleWeekday([3, 1], 2)).toEqual([1, 2, 3]);
    expect(toggleWeekday([1, 2, 3], 2)).toEqual([1, 3]);
  });
});
