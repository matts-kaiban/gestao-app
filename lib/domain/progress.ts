import type { DomainTask } from "./types";

/** Só o que o cálculo de progresso lê de uma tarefa. */
export type ProgressTask = Pick<DomainTask, "weight" | "status" | "recurrence">;

/** Progresso ponderado (0-100, inteiro) só das tarefas finitas. Sem tarefas finitas = 0. */
export function projectProgress(tasks: ProgressTask[]): number {
  let total = 0;
  let done = 0;
  for (const t of tasks) {
    if (t.recurrence !== null) continue;
    total += t.weight;
    if (t.status === "done") done += t.weight;
  }
  if (total === 0) return 0;
  return Math.round((done / total) * 100);
}

export function stageProgress(stageId: string, tasks: DomainTask[]): number {
  return projectProgress(tasks.filter((t) => t.stageId === stageId));
}
