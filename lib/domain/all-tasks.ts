import type { DomainTask } from "./types";

export type OpenTaskTag = { id: string; name: string; color: string | null };

/** Tarefa aberta e não recorrente, com o que "Todas as tarefas" mostra e filtra. */
export type OpenTask = DomainTask & {
  projectName: string | null;
  /** Categoria do projeto (tarefa avulsa não tem). */
  categoryId: string | null;
  tags: OpenTaskTag[];
};

export type OpenTaskFilters = {
  projectId?: string;
  categoryId?: string;
  tagId?: string;
};

/** Aplica os filtros (todos ao mesmo tempo); sem filtro devolve a lista toda. */
export function filterOpenTasks(
  tasks: OpenTask[],
  filters: OpenTaskFilters,
): OpenTask[] {
  return tasks.filter(
    (t) =>
      (!filters.projectId || t.projectId === filters.projectId) &&
      (!filters.categoryId || t.categoryId === filters.categoryId) &&
      (!filters.tagId || t.tags.some((tag) => tag.id === filters.tagId)),
  );
}

/** Agrupa por `dueDate` (ordem crescente); dentro do dia, pela posição. */
export function groupByDueDate(
  tasks: OpenTask[],
): { date: string; tasks: OpenTask[] }[] {
  const byDate = new Map<string, OpenTask[]>();
  for (const task of tasks) {
    if (task.dueDate === null) continue;
    const list = byDate.get(task.dueDate) ?? [];
    list.push(task);
    byDate.set(task.dueDate, list);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({
      date,
      tasks: list.sort((a, b) => a.position - b.position),
    }));
}
