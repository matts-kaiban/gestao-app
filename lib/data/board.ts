import type { DomainTask } from "@/lib/domain/types";
import { TASK_PAGE_SIZE } from "./projects";
import { toDomainTask, type Sb, type TaskRow } from "./mappers";

export type BoardTag = { id: string; name: string; color: string | null };

/** Tarefa do quadro: a tarefa do domínio mais o que o card mostra. */
export type BoardTask = DomainTask & {
  waitingOn: string | null;
  projectName: string;
  tags: BoardTag[];
};

const BOARD_SELECT =
  "id, user_id, project_id, stage_id, title, description_json, description_text, weight, status, position, due_date, waiting_on, recurrence, origin, ai_suggestion_id, created_at, completed_at, projects!inner(name, status), task_tags(tags(id, name, color))";

type BoardRow = TaskRow & {
  projects: { name: string; status: string };
  task_tags: { tags: BoardTag | null }[];
};

/**
 * Tarefas finitas (sem recorrência) com etiquetas e nome do projeto, para o
 * kanban. Com `projectId`, as do projeto (qualquer status dele, com `stageId`
 * opcional); sem ele, as de todos os projetos `active`. A leitura é paginada
 * até o total contado, para o max-rows do PostgREST não cortar em silêncio.
 */
export async function listBoardTasks(
  sb: Sb,
  opts: { projectId?: string; stageId?: string; pageSize?: number } = {},
): Promise<BoardTask[]> {
  const pageSize = opts.pageSize ?? TASK_PAGE_SIZE;
  const out: BoardTask[] = [];
  let total = Infinity;
  for (let from = 0; from < total;) {
    let query = sb
      .from("tasks")
      .select(BOARD_SELECT, { count: "exact" })
      .is("recurrence", null);
    if (opts.projectId) query = query.eq("project_id", opts.projectId);
    else query = query.eq("projects.status", "active");
    if (opts.stageId) query = query.eq("stage_id", opts.stageId);
    const { data, error, count } = await query
      .order("position")
      .order("created_at")
      .order("id")
      .range(from, from + pageSize - 1);
    if (error) throw error;
    if (count === null) throw new Error("O Supabase não devolveu a contagem");
    total = count;
    if (data.length === 0) break;
    from += data.length;
    for (const row of data as unknown as BoardRow[]) {
      out.push({
        ...toDomainTask(row),
        waitingOn: row.waiting_on,
        projectName: row.projects.name,
        tags: row.task_tags.flatMap((tt) => (tt.tags ? [tt.tags] : [])),
      });
    }
  }
  return out;
}
