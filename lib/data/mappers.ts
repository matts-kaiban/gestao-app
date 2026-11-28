import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProgressTask } from "@/lib/domain/progress";
import type { Database, Json, Tables } from "@/lib/supabase/database.types";
import type {
  DomainStage,
  DomainTask,
  Recurrence,
  TaskStatus,
  Weight,
} from "@/lib/domain/types";

/** Cliente recebido pelos repositórios (navegador, servidor ou testes). */
export type Sb = SupabaseClient<Database>;

// Linhas como chegam do Supabase. A coluna `fts` (tsvector da busca) nunca é
// lida pelo app, por isso fica fora dos tipos e dos selects.
export type TaskRow = Omit<Tables<"tasks">, "fts">;
export type ProjectRow = Omit<Tables<"projects">, "fts">;
export type StageRow = Tables<"stages">;
export type CategoryRow = Tables<"categories">;
export type ProjectLinkRow = Tables<"project_links">;
export type ResumeNoteRow = Tables<"resume_notes">;

export type ProjectStatus = "active" | "paused" | "done" | "archived";
export type TaskOrigin = "ai" | "user" | "template";

/** Colunas de `tasks` lidas pelo app (tudo menos `fts`). */
export const TASK_COLUMNS =
  "id, user_id, project_id, stage_id, title, description_json, description_text, weight, status, position, due_date, waiting_on, recurrence, origin, ai_suggestion_id, created_at, completed_at";

/** Colunas de `projects` lidas pelo app (tudo menos `fts`). */
export const PROJECT_COLUMNS =
  "id, user_id, name, description, category_id, color, status, deadline, created_at, updated_at, completed_at, ai_disabled, icon";

/** Devolve `data` de uma resposta do Supabase ou lança o erro dela. */
export function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  if (result.data === null || result.data === undefined)
    throw new Error("O Supabase não devolveu dados");
  return result.data;
}

/** Lança o erro de uma resposta do Supabase sem dados (update/delete sem select). */
export function check(result: { error: unknown }): void {
  if (result.error) throw result.error;
}

const WEIGHTS: readonly number[] = [1, 2, 3];
const STATUSES: readonly string[] = ["todo", "doing", "done"];

function toWeight(value: number): Weight {
  if (!WEIGHTS.includes(value)) throw new Error(`Peso inválido: ${value}`);
  return value as Weight;
}

function toStatus(value: string): TaskStatus {
  if (!STATUSES.includes(value)) throw new Error(`Status inválido: ${value}`);
  return value as TaskStatus;
}

function isInteger(value: unknown, min: number, max: number): value is number {
  return (
    Number.isInteger(value) &&
    (value as number) >= min &&
    (value as number) <= max
  );
}

/** Converte o jsonb `recurrence` (objeto ou texto JSON) na regra do domínio. */
export function parseRecurrence(value: Json | null): Recurrence | null {
  if (value === null) return null;
  const raw: unknown = typeof value === "string" ? JSON.parse(value) : value;
  const invalid = () =>
    new Error(`Recorrência inválida: ${JSON.stringify(raw)}`);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw invalid();
  const rule = raw as Record<string, unknown>;

  switch (rule.type) {
    case "daily":
      return { type: "daily" };
    case "weekdays": {
      const days = rule.days;
      if (!Array.isArray(days) || days.length === 0) throw invalid();
      if (!days.every((d) => isInteger(d, 1, 7))) throw invalid();
      return {
        type: "weekdays",
        days: [...new Set(days as number[])].sort((a, b) => a - b),
      };
    }
    case "timesPerWeek":
      if (!isInteger(rule.times, 1, 7)) throw invalid();
      return { type: "timesPerWeek", times: rule.times };
    default:
      throw invalid();
  }
}

/** `date` do Postgres -> `YYYY-MM-DD`. */
function toDateOnly(value: string | null): string | null {
  if (value === null) return null;
  const date = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error(`Data inválida: ${value}`);
  return date;
}

/** `timestamptz` do Postgres -> ISO 8601 em UTC (`...Z`). */
function toIsoTimestamp(value: string | null): string | null {
  if (value === null) return null;
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new Error(`Data e hora inválida: ${value}`);
  return new Date(ms).toISOString();
}

/** Colunas de `tasks` que o Hoje e "Todas as tarefas" leem (só o que o domínio usa). */
export const TASK_LIST_COLUMNS =
  "id, project_id, stage_id, title, weight, status, position, due_date, recurrence, completed_at";

type DomainTaskRow = Pick<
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

export function toDomainTask(row: DomainTaskRow): DomainTask {
  return {
    id: row.id,
    projectId: row.project_id,
    stageId: row.stage_id,
    title: row.title,
    weight: toWeight(row.weight),
    status: toStatus(row.status),
    position: row.position,
    dueDate: toDateOnly(row.due_date),
    recurrence: parseRecurrence(row.recurrence),
    completedAt: toIsoTimestamp(row.completed_at),
  };
}

/** Só os campos que o progresso usa (consulta leve da lista de projetos). */
export function toProgressTask(
  row: Pick<TaskRow, "weight" | "status" | "recurrence">,
): ProgressTask {
  return {
    weight: toWeight(row.weight),
    status: toStatus(row.status),
    recurrence: parseRecurrence(row.recurrence),
  };
}

export function toDomainStage(row: StageRow): DomainStage {
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    position: row.position,
    estWeeks: row.est_weeks,
  };
}
