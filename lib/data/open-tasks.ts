import type { OpenTask } from "@/lib/domain/all-tasks";
import { fetchAllPages } from "./paginate";
import { TASK_LIST_COLUMNS, toDomainTask, type Sb, type TaskRow } from "./mappers";

type OpenRow = Pick<
  TaskRow,
  | "id"
  | "project_id"
  | "stage_id"
  | "title"
  | "weight"
  | "status"
  | "position"
  | "due_date"
  | "recurrence"
  | "completed_at"
> & {
  projects: { name: string; status: string; category_id: string | null } | null;
  task_tags: { tags: { id: string; name: string; color: string | null } | null }[];
};

/** Projetos encerrados saem de "Todas as tarefas" (como saem do resto do app). */
const CLOSED = ["done", "archived"];

/**
 * Tarefas não recorrentes e não concluídas, sem data ou com data de hoje em
 * diante (as atrasadas ficam no Hoje), com projeto, categoria e etiquetas.
 * Leitura paginada até o total contado.
 */
export async function listOpenTasks(
  sb: Sb,
  today: string,
  pageSize?: number,
): Promise<OpenTask[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today))
    throw new Error(`Data inválida: ${today}`);
  const rows = await fetchAllPages<OpenRow>(
    (from, to) =>
      sb
        .from("tasks")
        .select(
          `${TASK_LIST_COLUMNS}, projects(name, status, category_id), task_tags(tags(id, name, color))`,
          { count: "exact" },
        )
        .is("recurrence", null)
        .neq("status", "done")
        .or(`due_date.is.null,due_date.gte.${today}`)
        .order("created_at")
        .order("id")
        .range(from, to) as unknown as PromiseLike<{
        data: OpenRow[] | null;
        error: unknown;
        count: number | null;
      }>,
    pageSize,
  );
  return rows
    .filter((row) => !row.projects || !CLOSED.includes(row.projects.status))
    .map((row) => ({
      ...toDomainTask(row),
      projectName: row.projects?.name ?? null,
      categoryId: row.projects?.category_id ?? null,
      tags: row.task_tags.flatMap((tt) => (tt.tags ? [tt.tags] : [])),
    }));
}
