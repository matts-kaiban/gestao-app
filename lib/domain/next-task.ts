import type { DomainStage, DomainTask } from "./types";

const isOpenFinite = (t: DomainTask) => t.recurrence === null && t.status !== "done";

/** Primeira etapa (por posição) com alguma tarefa finita aberta; null se não houver. */
export function currentStage(stages: DomainStage[], tasks: DomainTask[]): DomainStage | null {
  const ordered = [...stages].sort((a, b) => a.position - b.position);
  return ordered.find((s) => tasks.some((t) => t.stageId === s.id && isOpenFinite(t))) ?? null;
}

/** Override aberto, senão a tarefa `doing` (ou a `todo`) de menor posição na etapa atual. */
export function nextTask(
  stages: DomainStage[],
  tasks: DomainTask[],
  overrideTaskId?: string | null,
): DomainTask | null {
  if (overrideTaskId) {
    const override = tasks.find((t) => t.id === overrideTaskId);
    if (override && override.status !== "done") return override;
  }
  const stage = currentStage(stages, tasks);
  if (!stage) return null;
  const open = tasks
    .filter((t) => t.stageId === stage.id && isOpenFinite(t))
    .sort((a, b) => a.position - b.position);
  return open.find((t) => t.status === "doing") ?? open[0] ?? null;
}
