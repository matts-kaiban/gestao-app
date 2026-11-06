import type { Columns } from "./reorder";
import type { DomainTask, TaskStatus } from "./types";

/** Colunas fixas do kanban (v1): o status da tarefa decide a coluna. */
export const KANBAN_COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: "todo", label: "A fazer" },
  { status: "doing", label: "Fazendo" },
  { status: "done", label: "Feito" },
];

export type KanbanFilter = { stageId?: string; projectId?: string };

type BoardTask = Pick<
  DomainTask,
  "id" | "projectId" | "stageId" | "status" | "position" | "recurrence"
>;

/**
 * Tarefas do quadro: só as finitas (as recorrentes ficam em Hoje), com o
 * filtro de projeto e/ou etapa. Mantém a ordem de chegada.
 */
export function filterBoardTasks<T extends BoardTask>(
  tasks: T[],
  filter: KanbanFilter,
): T[] {
  return tasks.filter(
    (t) =>
      t.recurrence === null &&
      (filter.projectId === undefined || t.projectId === filter.projectId) &&
      (filter.stageId === undefined || t.stageId === filter.stageId),
  );
}

/** Tarefas por status, cada coluna por posição (empate: ordem de chegada). */
export function groupByStatus<T extends BoardTask>(
  tasks: T[],
): Record<TaskStatus, T[]> {
  const grouped: Record<TaskStatus, T[]> = { todo: [], doing: [], done: [] };
  for (const t of tasks) grouped[t.status].push(t);
  for (const { status } of KANBAN_COLUMNS) {
    grouped[status].sort((a, b) => a.position - b.position);
  }
  return grouped;
}

/**
 * Troca o status da tarefa (`done` grava a conclusão agora; os outros a
 * limpam), como o `updateTask` faz no banco. Serve para o resultado otimista.
 */
export function withStatus<T extends Pick<DomainTask, "id" | "completedAt">>(
  tasks: T[],
  id: string,
  status: TaskStatus,
  now = new Date(),
): T[] {
  return tasks.map((t) =>
    t.id === id
      ? {
          ...t,
          status,
          completedAt: status === "done" ? now.toISOString() : null,
        }
      : t,
  );
}

/** Ids por coluna de status, no formato que os helpers de `reorder` usam. */
export function statusColumns(tasks: BoardTask[]): Columns {
  const grouped = groupByStatus(tasks);
  return Object.fromEntries(
    KANBAN_COLUMNS.map(({ status }) => [
      status,
      grouped[status].map((t) => t.id),
    ]),
  );
}
