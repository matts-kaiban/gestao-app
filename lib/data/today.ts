import { nextTask } from "@/lib/domain/next-task";
import { dayRangeInSaoPaulo, todayInSaoPaulo, weekRange } from "@/lib/domain/dates";
import type { buildToday } from "@/lib/domain/today";
import type { DomainStage, DomainTask } from "@/lib/domain/types";
import { fetchAllPages } from "./paginate";
import {
  check,
  TASK_LIST_COLUMNS,
  toDomainTask,
  type Sb,
  type TaskRow,
} from "./mappers";
import { touchSessionQuietly } from "./sessions";
import { updateTask } from "./tasks";

export type TodayInput = Parameters<typeof buildToday>[0];

type ListRow = Pick<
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
>;

/** Projetos cujas tarefas entram no Hoje e em "Todas as tarefas". */
export const OPEN_PROJECT_STATUSES = ["active", "paused"];

/** A ação do Hoje carimba o dia em que foi feita: o "Desfazer" usa exatamente esse dia. */
export function stampDate<T extends object>(
  action: T,
  now: Date = new Date(),
): T & { date: string } {
  return { ...action, date: todayInSaoPaulo(now) };
}

/** Violação de índice único do Postgres. */
const UNIQUE_VIOLATION = "23505";

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === UNIQUE_VIOLATION
  );
}

/** A data vai para um filtro `or(...)` do PostgREST: só YYYY-MM-DD. */
function assertDate(date: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Data inválida: ${date}`);
}

/**
 * Tudo o que `buildToday` precisa, só do usuário logado (RLS) e só com os
 * campos que o Hoje usa: tarefas abertas atrasadas, de hoje ou recorrentes,
 * os projetos (id, nome, status), as conclusões da semana e os projetos
 * escondidos hoje. Leituras paginadas.
 */
export async function fetchTodayInput(
  sb: Sb,
  today: string,
): Promise<TodayInput> {
  assertDate(today);
  const { start } = weekRange(today);

  const [loose, inProjects, projects, completions, hidden] = await Promise.all([
    // Tarefas sem projeto.
    fetchAllPages<ListRow>((from, to) =>
      sb
        .from("tasks")
        .select(TASK_LIST_COLUMNS, { count: "exact" })
        .is("project_id", null)
        .neq("status", "done")
        .or(`recurrence.not.is.null,due_date.lte.${today}`)
        .order("id")
        .range(from, to),
    ),
    // Tarefas de projetos ativos ou pausados (encerrados e arquivados ficam de fora).
    fetchAllPages<ListRow>(
      (from, to) =>
        sb
          .from("tasks")
          .select(`${TASK_LIST_COLUMNS}, projects!inner(status)`, {
            count: "exact",
          })
          .in("projects.status", OPEN_PROJECT_STATUSES)
          .neq("status", "done")
          .or(`recurrence.not.is.null,due_date.lte.${today}`)
          .order("id")
          .range(from, to) as unknown as PromiseLike<{
          data: ListRow[] | null;
          error: unknown;
          count: number | null;
        }>,
    ),
    fetchAllPages((from, to) =>
      sb
        .from("projects")
        .select("id, name, status", { count: "exact" })
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      sb
        .from("task_completions")
        .select("task_id, date", { count: "exact" })
        .gte("date", start)
        .lte("date", today)
        .order("id")
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      sb
        .from("today_hidden")
        .select("project_id", { count: "exact" })
        .eq("date", today)
        .order("project_id")
        .range(from, to),
    ),
  ]);

  return {
    tasks: [...loose, ...inProjects].map(toDomainTask),
    projects,
    completions: completions.map((c) => ({ taskId: c.task_id, date: c.date })),
    hiddenProjectIds: hidden.map((h) => h.project_id),
    today,
  };
}

/**
 * Conclui a tarefa no dia `today`. Recorrente: grava `task_completions` e nunca
 * mexe no status; concluir de novo no mesmo dia não faz nada. Comum: status
 * `done` (e `completed_at`).
 */
export async function completeTask(
  sb: Sb,
  task: DomainTask,
  today: string,
): Promise<void> {
  if (task.recurrence === null) {
    await updateTask(sb, task.id, { status: "done" });
    return;
  }
  const { error } = await sb
    .from("task_completions")
    .insert({ task_id: task.id, date: today });
  if (error && !isUniqueViolation(error)) throw error;
  touchSessionQuietly(sb, task.projectId);
}

/**
 * Desfaz `completeTask`. Recorrente: apaga só a conclusão daquele dia. Comum:
 * volta ao status que a tarefa tinha (`task` é a tarefa antes de concluir).
 */
export async function undoCompleteTask(
  sb: Sb,
  task: DomainTask,
  today: string,
): Promise<void> {
  if (task.recurrence === null) {
    await updateTask(sb, task.id, {
      status: task.status === "done" ? "todo" : task.status,
    });
    return;
  }
  check(
    await sb
      .from("task_completions")
      .delete()
      .eq("task_id", task.id)
      .eq("date", today),
  );
  touchSessionQuietly(sb, task.projectId);
}

/** "Hoje não": esconde a linha "Avançar em X" do projeto só neste dia. */
export async function hideProjectToday(
  sb: Sb,
  projectId: string,
  today: string,
): Promise<void> {
  check(
    await sb
      .from("today_hidden")
      .upsert(
        { project_id: projectId, date: today },
        { onConflict: "project_id,date", ignoreDuplicates: true },
      ),
  );
}

/** Desfaz o "Hoje não". */
export async function unhideProjectToday(
  sb: Sb,
  projectId: string,
  today: string,
): Promise<void> {
  check(
    await sb
      .from("today_hidden")
      .delete()
      .eq("project_id", projectId)
      .eq("date", today),
  );
}

/**
 * A próxima tarefa (`nextTask`, respeitando a escolhida pelo usuário) de cada
 * projeto ativo, por id do projeto. Três leituras paginadas: etapas, tarefas
 * finitas abertas e escolhas manuais.
 */
export async function listNextTasks(
  sb: Sb,
): Promise<Record<string, DomainTask>> {
  const [stageRows, taskRows, overrides] = await Promise.all([
    fetchAllPages((from, to) =>
      sb
        .from("stages")
        .select("id, project_id, name, position, projects!inner(status)", {
          count: "exact",
        })
        .eq("projects.status", "active")
        .order("id")
        .range(from, to),
    ),
    fetchAllPages<ListRow>((from, to) =>
      sb
        .from("tasks")
        .select(`${TASK_LIST_COLUMNS}, projects!inner(status)`, {
          count: "exact",
        })
        .eq("projects.status", "active")
        .is("recurrence", null)
        .neq("status", "done")
        .order("id")
        .range(from, to) as unknown as PromiseLike<{
        data: ListRow[] | null;
        error: unknown;
        count: number | null;
      }>,
    ),
    fetchAllPages((from, to) =>
      sb
        .from("next_task_overrides")
        .select("project_id, task_id", { count: "exact" })
        .order("project_id")
        .range(from, to),
    ),
  ]);

  const stagesByProject = new Map<string, DomainStage[]>();
  for (const s of stageRows) {
    const list = stagesByProject.get(s.project_id) ?? [];
    list.push({
      id: s.id,
      projectId: s.project_id,
      name: s.name,
      position: s.position,
    });
    stagesByProject.set(s.project_id, list);
  }
  const tasksByProject = new Map<string, DomainTask[]>();
  for (const row of taskRows) {
    if (!row.project_id) continue;
    const list = tasksByProject.get(row.project_id) ?? [];
    list.push(toDomainTask(row));
    tasksByProject.set(row.project_id, list);
  }
  const overrideByProject = new Map(
    overrides.map((o) => [o.project_id, o.task_id]),
  );

  const out: Record<string, DomainTask> = {};
  for (const [projectId, stages] of stagesByProject) {
    const next = nextTask(
      stages,
      tasksByProject.get(projectId) ?? [],
      overrideByProject.get(projectId),
    );
    if (next) out[projectId] = next;
  }
  return out;
}

/** Tarefas finitas concluídas no dia `today` (fuso de Brasília), da mais recente para a mais antiga. */
export async function listCompletedToday(
  sb: Sb,
  today: string,
): Promise<DomainTask[]> {
  assertDate(today);
  const { start, end } = dayRangeInSaoPaulo(today);
  const rows = await fetchAllPages<ListRow>((from, to) =>
    sb
      .from("tasks")
      .select(TASK_LIST_COLUMNS, { count: "exact" })
      .eq("status", "done")
      .gte("completed_at", start)
      .lte("completed_at", end)
      .order("completed_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  return rows.map(toDomainTask);
}
