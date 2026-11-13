import { projectProgress } from "@/lib/domain/progress";
import type { DomainTask } from "@/lib/domain/types";
import type { Json } from "@/lib/supabase/database.types";
import {
  check,
  must,
  PROJECT_COLUMNS,
  TASK_LIST_COLUMNS,
  toDomainTask,
  type ProjectRow,
  type Sb,
  type StageRow,
  type TaskRow,
} from "./mappers";
import { fetchAllPages } from "./paginate";

const PROJECT_ORDER_KEY = "project_order";

export function sortProjectsByOrder<T extends { id: string }>(
  projects: readonly T[],
  orderedIds: readonly string[],
): T[] {
  if (orderedIds.length === 0) return [...projects];
  const indexById = new Map(orderedIds.map((id, i) => [id, i]));
  return [...projects].sort((a, b) => {
    const ia = indexById.get(a.id);
    const ib = indexById.get(b.id);
    if (ia !== undefined && ib !== undefined) return ia - ib;
    if (ia !== undefined) return -1;
    if (ib !== undefined) return 1;
    return 0;
  });
}

export async function getProjectOrder(sb: Sb): Promise<string[]> {
  try {
    const { data, error } = await sb
      .from("settings")
      .select("value_json")
      .eq("key", PROJECT_ORDER_KEY)
      .maybeSingle();
    if (error || !Array.isArray(data?.value_json)) return [];
    return data.value_json.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export async function saveProjectOrder(
  sb: Sb,
  orderedIds: string[],
): Promise<void> {
  check(
    await sb.from("settings").upsert(
      {
        key: PROJECT_ORDER_KEY,
        value_json: orderedIds as unknown as Json,
      },
      { onConflict: "user_id,key" },
    ),
  );
}

export type ProjectSegments = {
  done: number;
  inProgress: number;
  todo: number;
};

export type WorkspaceProject = ProjectRow & {
  progress: number;
  segments: ProjectSegments;
};

export type WeeklyFocusItem = {
  weekStart: string;
  projectId: string;
  stageId: string | null;
};

export type WorkspaceData = {
  projects: WorkspaceProject[];
  stages: StageRow[];
  tasks: DomainTask[];
  weeklyFocus: WeeklyFocusItem | null;
};

type ListTaskRow = Pick<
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

function computeSegments(tasks: DomainTask[]): ProjectSegments {
  let total = 0;
  let done = 0;
  let doing = 0;
  let todo = 0;
  for (const t of tasks) {
    if (t.recurrence !== null) continue;
    total += t.weight;
    if (t.status === "done") done += t.weight;
    else if (t.status === "doing") doing += t.weight;
    else todo += t.weight;
  }
  if (total === 0) return { done: 0, inProgress: 0, todo: 0 };
  const donePct = Math.round((done / total) * 100);
  const doingPct = Math.round((doing / total) * 100);
  const todoPct = Math.max(0, 100 - donePct - doingPct);
  return { done: donePct, inProgress: doingPct, todo: todoPct };
}

/** Dados consolidados do Workspace (Projetos ativos, etapas/marcos, tarefas e foco da semana). */
export async function getWorkspaceData(
  sb: Sb,
  weekStart: string,
): Promise<WorkspaceData> {
  const [projectsRes, stageRows, taskRows, focusRes, orderedIds] =
    await Promise.all([
      sb
        .from("projects")
        .select(PROJECT_COLUMNS)
        .eq("status", "active")
        .order("created_at", { ascending: true }),
      fetchAllPages<StageRow>(
        (from, to) =>
          sb
            .from("stages")
            .select(
              "id, user_id, project_id, name, position, kind, est_weeks, est_start, est_end, projects!inner(status)",
              { count: "exact" },
            )
            .eq("projects.status", "active")
            .order("position")
            .order("id")
            .range(from, to) as unknown as PromiseLike<{
            data: StageRow[] | null;
            error: unknown;
            count: number | null;
          }>,
      ),
      fetchAllPages<ListTaskRow>(
        (from, to) =>
          sb
            .from("tasks")
            .select(`${TASK_LIST_COLUMNS}, projects!inner(status)`, {
              count: "exact",
            })
            .eq("projects.status", "active")
            .order("position")
            .order("id")
            .range(from, to) as unknown as PromiseLike<{
            data: ListTaskRow[] | null;
            error: unknown;
            count: number | null;
          }>,
      ),
      sb
        .from("weekly_focus")
        .select("week_start, project_id, stage_id")
        .eq("week_start", weekStart)
        .maybeSingle(),
      getProjectOrder(sb),
    ]);

  const rawProjects = must(projectsRes);
  if (focusRes.error) throw focusRes.error;

  const tasks = taskRows.map(toDomainTask);
  const tasksByProject = new Map<string, DomainTask[]>();
  for (const t of tasks) {
    if (!t.projectId) continue;
    const list = tasksByProject.get(t.projectId) ?? [];
    list.push(t);
    tasksByProject.set(t.projectId, list);
  }

  const unsortedProjects: WorkspaceProject[] = rawProjects.map((p) => {
    const pTasks = tasksByProject.get(p.id) ?? [];
    return {
      ...p,
      progress: projectProgress(pTasks),
      segments: computeSegments(pTasks),
    };
  });
  const projects = sortProjectsByOrder(unsortedProjects, orderedIds);

  const weeklyFocus: WeeklyFocusItem | null = focusRes.data
    ? {
        weekStart: focusRes.data.week_start,
        projectId: focusRes.data.project_id,
        stageId: focusRes.data.stage_id,
      }
    : null;

  return {
    projects,
    stages: stageRows,
    tasks,
    weeklyFocus,
  };
}

export async function upsertWeeklyFocus(
  sb: Sb,
  input: { weekStart: string; projectId: string; stageId?: string | null },
): Promise<void> {
  check(
    await sb.from("weekly_focus").upsert(
      {
        week_start: input.weekStart,
        project_id: input.projectId,
        stage_id: input.stageId ?? null,
      },
      { onConflict: "user_id,week_start" },
    ),
  );
}
