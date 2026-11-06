import { weekRange } from "./dates";
import type { DomainTask } from "./types";

export interface Completion {
  taskId: string;
  date: string;
}

/** Dia da semana ISO (1 = segunda ... 7 = domingo) de uma data YYYY-MM-DD. */
function isoWeekday(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = domingo
  return dow === 0 ? 7 : dow;
}

/** A tarefa vence na data? Recorrente: pela regra e pelas conclusões; comum: aberta e com dueDate <= data. */
export function isDueOn(task: DomainTask, date: string, completions: Completion[]): boolean {
  if (task.status === "done") return false;
  const rule = task.recurrence;
  if (rule === null) return task.dueDate !== null && task.dueDate <= date;

  const mine = completions.filter((c) => c.taskId === task.id);
  if (mine.some((c) => c.date === date)) return false;

  switch (rule.type) {
    case "daily":
      return true;
    case "weekdays":
      return rule.days.includes(isoWeekday(date));
    case "timesPerWeek": {
      const { start, end } = weekRange(date);
      const count = mine.filter((c) => c.date >= start && c.date <= end).length;
      return count < rule.times;
    }
  }
}
