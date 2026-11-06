import { isDueOn, type Completion } from "./recurrence";
import type { DomainTask } from "./types";

export type TodayItem =
  | { kind: "task"; task: DomainTask; overdue: boolean }
  | { kind: "recurring"; task: DomainTask }
  | { kind: "project"; projectId: string; name: string };

export function buildToday(input: {
  tasks: DomainTask[];
  projects: { id: string; name: string; status: string }[];
  completions: Completion[];
  hiddenProjectIds: string[];
  today: string;
}): TodayItem[] {
  const { tasks, projects, completions, hiddenProjectIds, today } = input;
  const open = tasks.filter((t) => t.status !== "done");
  const finite = open.filter((t) => t.recurrence === null && t.dueDate !== null);

  const overdue = finite
    .filter((t) => (t.dueDate as string) < today)
    .sort((a, b) => (a.dueDate as string).localeCompare(b.dueDate as string) || a.position - b.position);
  const dueToday = finite.filter((t) => t.dueDate === today).sort((a, b) => a.position - b.position);
  const recurring = open
    .filter((t) => t.recurrence !== null && isDueOn(t, today, completions))
    .sort((a, b) => a.position - b.position);

  return [
    ...overdue.map((task): TodayItem => ({ kind: "task", task, overdue: true })),
    ...dueToday.map((task): TodayItem => ({ kind: "task", task, overdue: false })),
    ...recurring.map((task): TodayItem => ({ kind: "recurring", task })),
    ...projects
      .filter((p) => p.status === "active" && !hiddenProjectIds.includes(p.id))
      .map((p): TodayItem => ({ kind: "project", projectId: p.id, name: p.name })),
  ];
}
