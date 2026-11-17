import type { DomainStage, DomainTask } from "./types";

/** Situação de uma etapa na central: feita, em andamento ou não iniciada. */
export type StageState = "done" | "doing" | "todo";

const isFiniteTask = (t: DomainTask) => t.recurrence === null;

/**
 * Feita = tem tarefa finita e todas estão concluídas; em andamento = alguma
 * concluída ou em "fazendo"; senão, não iniciada (inclusive etapa vazia).
 */
export function stageState(stageId: string, tasks: DomainTask[]): StageState {
  const own = tasks.filter((t) => t.stageId === stageId && isFiniteTask(t));
  if (own.length > 0 && own.every((t) => t.status === "done")) return "done";
  if (own.some((t) => t.status !== "todo")) return "doing";
  return "todo";
}

/** Peso das tarefas finitas em cada situação (a barra Feito/Fazendo/A fazer). */
export function progressSegments(tasks: DomainTask[]): {
  done: number;
  doing: number;
  todo: number;
} {
  const segments = { done: 0, doing: 0, todo: 0 };
  for (const t of tasks) {
    if (!isFiniteTask(t)) continue;
    segments[t.status] += t.weight;
  }
  return segments;
}

/**
 * Esforço restante em semanas: soma das semanas estimadas das etapas, cada uma
 * proporcional ao peso que ainda falta nela (etapa sem tarefas conta inteira).
 * null quando nenhuma etapa aberta tem estimativa (não dá para dizer nada).
 */
export function remainingWeeks(
  stages: DomainStage[],
  tasks: DomainTask[],
): number | null {
  let total = 0;
  let estimated = false;
  for (const stage of stages) {
    const weeks = stage.estWeeks;
    if (weeks == null || weeks <= 0) continue;
    const own = tasks.filter((t) => t.stageId === stage.id && isFiniteTask(t));
    const all = own.reduce((sum, t) => sum + t.weight, 0);
    const open = own
      .filter((t) => t.status !== "done")
      .reduce((sum, t) => sum + t.weight, 0);
    if (all > 0 && open === 0) continue;
    estimated = true;
    total += all === 0 ? weeks : (weeks * open) / all;
  }
  return estimated ? total : null;
}

/** "~2 semanas", "~1 semana", "menos de 1 semana". */
export function formatWeeks(weeks: number): string {
  if (weeks < 0.5) return "menos de 1 semana";
  const rounded = Math.round(weeks);
  return `~${rounded} ${rounded === 1 ? "semana" : "semanas"}`;
}

const MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

/**
 * `YYYY-MM-DD` -> "14 nov" (ou "14 nov 2026" com `withYear`, ou quando o ano
 * não é `currentYear`). Sem passar por fuso.
 */
export function formatShortDate(
  ymd: string,
  opts: { withYear?: boolean; currentYear?: number } = {},
): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const label = `${d} ${MONTHS[m - 1]}`;
  const showYear =
    opts.withYear || (opts.currentYear !== undefined && y !== opts.currentYear);
  return showYear ? `${label} ${y}` : label;
}

/** Texto sem acento e em minúsculas, para a busca da lista. */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}
