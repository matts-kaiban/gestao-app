import type { Recurrence } from "./types";

export type RecurrenceKind = "none" | "daily" | "weekdays" | "timesPerWeek";

/**
 * Estado do formulário de recorrência do detalhe da tarefa. Guarda os dias e
 * as vezes mesmo fora do modo deles, para trocar de modo sem perder a escolha.
 */
export type RecurrenceForm = {
  kind: RecurrenceKind;
  /** 1 = segunda ... 7 = domingo. */
  days: number[];
  times: number;
};

export type RecurrenceResult =
  | { ok: true; recurrence: Recurrence | null }
  | { ok: false; error: string };

/** Dias da semana (seg..dom) com o rótulo curto dos chips. */
export const WEEKDAY_OPTIONS = [
  { day: 1, short: "seg", label: "segunda" },
  { day: 2, short: "ter", label: "terça" },
  { day: 3, short: "qua", label: "quarta" },
  { day: 4, short: "qui", label: "quinta" },
  { day: 5, short: "sex", label: "sexta" },
  { day: 6, short: "sáb", label: "sábado" },
  { day: 7, short: "dom", label: "domingo" },
] as const;

const DEFAULT_TIMES = 3;

const isDay = (d: number) => Number.isInteger(d) && d >= 1 && d <= 7;
const sortedDays = (days: number[]) =>
  [...new Set(days.filter(isDay))].sort((a, b) => a - b);

export function recurrenceToForm(rule: Recurrence | null): RecurrenceForm {
  const form: RecurrenceForm = { kind: "none", days: [], times: DEFAULT_TIMES };
  if (!rule) return form;
  switch (rule.type) {
    case "daily":
      return { ...form, kind: "daily" };
    case "weekdays":
      return { ...form, kind: "weekdays", days: sortedDays(rule.days) };
    case "timesPerWeek":
      return { ...form, kind: "timesPerWeek", times: rule.times };
  }
}

/** Regra a gravar, ou o motivo de ainda não dar para gravar. */
export function formToRecurrence(form: RecurrenceForm): RecurrenceResult {
  switch (form.kind) {
    case "none":
      return { ok: true, recurrence: null };
    case "daily":
      return { ok: true, recurrence: { type: "daily" } };
    case "weekdays": {
      const days = sortedDays(form.days);
      return days.length
        ? { ok: true, recurrence: { type: "weekdays", days } }
        : { ok: false, error: "Escolha pelo menos um dia." };
    }
    case "timesPerWeek":
      return Number.isInteger(form.times) && form.times >= 1 && form.times <= 7
        ? { ok: true, recurrence: { type: "timesPerWeek", times: form.times } }
        : { ok: false, error: "Escolha de 1 a 7 vezes por semana." };
  }
}

/** Liga ou desliga um dia, devolvendo os dias em ordem (seg..dom). */
export function toggleWeekday(days: number[], day: number): number[] {
  return days.includes(day)
    ? sortedDays(days.filter((d) => d !== day))
    : sortedDays([...days, day]);
}
