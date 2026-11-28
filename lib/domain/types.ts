export type Weight = 1 | 2 | 3;
export type TaskStatus = "todo" | "doing" | "done";
export type Recurrence =
  | { type: "daily" }
  | { type: "weekdays"; days: number[] } // 1 = segunda ... 7 = domingo
  | { type: "timesPerWeek"; times: number };

export interface DomainTask {
  id: string;
  projectId: string | null;
  stageId: string | null;
  title: string;
  weight: Weight;
  status: TaskStatus;
  position: number;
  dueDate: string | null;
  recurrence: Recurrence | null;
  completedAt: string | null;
}

export interface DomainStage {
  id: string;
  projectId: string;
  name: string;
  position: number;
  /** Semanas estimadas da etapa (`stages.est_weeks`); null/ausente = sem estimativa. */
  estWeeks?: number | null;
}
