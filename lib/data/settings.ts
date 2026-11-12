import type { DomainTask, Recurrence } from "@/lib/domain/types";
import type { Json } from "@/lib/supabase/database.types";
import {
  check,
  must,
  TASK_LIST_COLUMNS,
  toDomainTask,
  type Sb,
} from "./mappers";

export type RoutineFrequency = "Diária" | "Seg a sex" | "3x na semana";

export type RoutineConfig = {
  id: string;
  title: string;
  freq: RoutineFrequency;
  completedDates?: string[];
};

export type AppPreferences = {
  homeScreen: "Hoje" | "Caixa" | "Workspace";
  defaultView: "Lista" | "Kanban" | "Roadmap";
  roadmapPeriod: "Semanas" | "Semestre" | "Trimestre" | "Ano";
  weekStartsOn: "Segunda-feira" | "Domingo";
  projectsPerDay: number;
  hideUntil: "Amanhã" | "Em 2 dias" | "Na próxima semana";
  planDayReminder: boolean;
  planDayReminderTime: string;
  routines: RoutineConfig[];
  staleInboxDays: 3 | 5 | 7;
  inboxAiTips: boolean;
  saveWithEnter: boolean;
  statusLabels: { todo: string; doing: string; done: string };
  effortLabels: { light: string; medium: string; heavy: string };
  notifyDeadlines: boolean;
  notifyDeadlinesBefore: "No dia" | "1 dia antes" | "3 dias antes";
  notifyMilestones: boolean;
  notifyStaleInbox: boolean;
  notifyEndDaySummary: boolean;
  notifyEndDaySummaryTime: string;
};

export const DEFAULT_PREFERENCES: AppPreferences = {
  homeScreen: "Hoje",
  defaultView: "Roadmap",
  roadmapPeriod: "Semestre",
  weekStartsOn: "Segunda-feira",
  projectsPerDay: 4,
  hideUntil: "Amanhã",
  planDayReminder: true,
  planDayReminderTime: "08:30",
  routines: [
    { id: "rt1", title: "Revisar a caixa de entrada", freq: "Diária", completedDates: [] },
    { id: "rt2", title: "Planejar o dia", freq: "Diária", completedDates: [] },
    { id: "rt3", title: "Estudar UX · 30 min", freq: "Seg a sex", completedDates: [] },
    { id: "rt4", title: "Responder e-mails", freq: "Diária", completedDates: [] },
  ],
  staleInboxDays: 3,
  inboxAiTips: true,
  saveWithEnter: true,
  statusLabels: {
    todo: "A fazer",
    doing: "Fazendo",
    done: "Feito",
  },
  effortLabels: {
    light: "Até 1 hora",
    medium: "Meio dia",
    heavy: "1 dia ou mais",
  },
  notifyDeadlines: true,
  notifyDeadlinesBefore: "1 dia antes",
  notifyMilestones: true,
  notifyStaleInbox: true,
  notifyEndDaySummary: false,
  notifyEndDaySummaryTime: "18:00",
};

const PREFS_KEY = "app_preferences";

export async function getPreferences(sb: Sb): Promise<AppPreferences> {
  const { data, error } = await sb
    .from("settings")
    .select("value_json")
    .eq("key", PREFS_KEY)
    .maybeSingle();
  if (error) throw error;
  if (!data?.value_json || typeof data.value_json !== "object" || Array.isArray(data.value_json)) {
    return DEFAULT_PREFERENCES;
  }
  const raw = data.value_json as Partial<AppPreferences>;
  return {
    ...DEFAULT_PREFERENCES,
    ...raw,
    routines: Array.isArray(raw.routines)
      ? raw.routines
      : DEFAULT_PREFERENCES.routines,
    statusLabels: {
      ...DEFAULT_PREFERENCES.statusLabels,
      ...(raw.statusLabels ?? {}),
    },
    effortLabels: {
      ...DEFAULT_PREFERENCES.effortLabels,
      ...(raw.effortLabels ?? {}),
    },
  };
}

export async function savePreferences(
  sb: Sb,
  patch: Partial<AppPreferences>,
): Promise<AppPreferences> {
  const current = await getPreferences(sb);
  const next: AppPreferences = {
    ...current,
    ...patch,
    statusLabels: {
      ...current.statusLabels,
      ...(patch.statusLabels ?? {}),
    },
    effortLabels: {
      ...current.effortLabels,
      ...(patch.effortLabels ?? {}),
    },
  };
  check(
    await sb.from("settings").upsert(
      {
        key: PREFS_KEY,
        value_json: next as unknown as Json,
      },
      { onConflict: "user_id,key" },
    ),
  );
  return next;
}

/** Lista as rotinas do usuário (tarefas avulsas recorrentes ativas). */
export async function listRoutines(sb: Sb): Promise<DomainTask[]> {
  const rows = must(
    await sb
      .from("tasks")
      .select(TASK_LIST_COLUMNS)
      .is("project_id", null)
      .not("recurrence", "is", null)
      .neq("status", "done")
      .order("created_at", { ascending: true }),
  );
  return rows.map(toDomainTask);
}

/** Cria uma nova rotina recorrente. */
export async function createRoutine(
  sb: Sb,
  input: { title: string; recurrence: Recurrence },
): Promise<DomainTask> {
  const row = must(
    await sb
      .from("tasks")
      .insert({
        title: input.title.trim(),
        project_id: null,
        stage_id: null,
        weight: 1,
        recurrence: input.recurrence as unknown as Json,
        origin: "user",
      })
      .select(TASK_LIST_COLUMNS)
      .single(),
  );
  return toDomainTask(row);
}

/** Atualiza a frequência de uma rotina recorrente. */
export async function updateRoutineRecurrence(
  sb: Sb,
  id: string,
  recurrence: Recurrence,
): Promise<DomainTask> {
  const row = must(
    await sb
      .from("tasks")
      .update({ recurrence: recurrence as unknown as Json })
      .eq("id", id)
      .select(TASK_LIST_COLUMNS)
      .single(),
  );
  return toDomainTask(row);
}

/** Remove uma rotina recorrente. */
export async function deleteRoutine(sb: Sb, id: string): Promise<void> {
  check(await sb.from("tasks").delete().eq("id", id));
}
