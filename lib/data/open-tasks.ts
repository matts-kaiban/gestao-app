import type { OpenTask } from "@/lib/domain/all-tasks";
import { fetchAllPages } from "./paginate";
import { TASK_LIST_COLUMNS, toDomainTask, type Sb, type TaskRow } from "./mappers";
import { OPEN_PROJECT_STATUSES } from "./today";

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

type PageResult = {
  data: OpenRow[] | null;
  error: unknown;
  count: number | null;
};

const SELECT = `${TASK_LIST_COLUMNS}, task_tags(tags(id, name, color))`;

/**
 * Tarefas não recorrentes e não concluídas, sem data ou com data de hoje em
 * diante (as atrasadas ficam no Hoje), de projetos ativos ou pausados ou sem
 * projeto, com projeto, categoria e etiquetas. Duas leituras paginadas (sem
 * projeto / com projeto aberto): tarefas de projetos encerrados nem são baixadas.
 */
export async function listOpenTasks(
  sb: Sb,
  today: string,
  pageSize?: number,
): Promise<OpenTask[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today))
    throw new Error(`Data inválida: ${today}`);
  const dateFilter = `due_date.is.null,due_date.gte.${today}`;
  const [loose, inProjects] = await Promise.all([
    fetchAllPages<OpenRow>(
      (from, to) =>
        sb
          .from("tasks")
          .select(SELECT, { count: "exact" })
          .is("project_id", null)
          .is("recurrence", null)
          .neq("status", "done")
          .or(dateFilter)
          .order("created_at")
          .order("id")
          .range(from, to) as unknown as PromiseLike<PageResult>,
      pageSize,
    ),
    fetchAllPages<OpenRow>(
      (from, to) =>
        sb
          .from("tasks")
          .select(`${SELECT}, projects!inner(name, status, category_id)`, {
            count: "exact",
          })
          .in("projects.status", OPEN_PROJECT_STATUSES)
          .is("recurrence", null)
          .neq("status", "done")
          .or(dateFilter)
          .order("created_at")
          .order("id")
          .range(from, to) as unknown as PromiseLike<PageResult>,
      pageSize,
    ),
  ]);
  return [...loose, ...inProjects].map((row) => ({
    ...toDomainTask(row),
    projectName: row.projects?.name ?? null,
    categoryId: row.projects?.category_id ?? null,
    tags: row.task_tags.flatMap((tt) => (tt.tags ? [tt.tags] : [])),
  }));
}
