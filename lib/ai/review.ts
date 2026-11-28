import type { StructureInput } from "@/lib/data/projects";
import { reorderIds, type Columns } from "@/lib/domain/reorder";
import type { Weight } from "@/lib/domain/types";
import type { BreakdownResult } from "./schemas";

/**
 * Estado da tela de revisão da quebra (IA6). Tudo fica só no navegador até
 * "Criar projeto" (IA10); os ids são locais, só para editar e arrastar.
 */
export type ReviewTask = {
  id: string;
  title: string;
  weight: Weight;
  /** Desmarcada = fica de fora do projeto criado. */
  checked: boolean;
};

export type ReviewStage = {
  id: string;
  name: string;
  estWeeks: number | null;
  tasks: ReviewTask[];
};

export type ReviewState = {
  name: string;
  categoryId: string | null;
  deadline: string | null;
  stages: ReviewStage[];
};

export type ReviewAction =
  | { type: "setName"; name: string }
  | { type: "setDeadline"; deadline: string | null }
  | { type: "renameStage"; stageId: string; name: string }
  | { type: "addStage"; id: string; name: string }
  | { type: "removeStage"; stageId: string }
  | { type: "moveStage"; activeId: string; overId: string }
  | { type: "toggleTask"; taskId: string; checked: boolean }
  | { type: "renameTask"; taskId: string; title: string }
  | { type: "setWeight"; taskId: string; weight: Weight }
  | { type: "addTask"; stageId: string; id: string; title: string }
  | { type: "removeTask"; taskId: string }
  | { type: "moveTask"; taskId: string; toStageId: string; index: number }
  | { type: "setColumns"; columns: Columns };

/** Estado inicial a partir da saída da IA: tudo marcado. */
export function reviewFromBreakdown(
  result: BreakdownResult,
  newId: () => string = () => crypto.randomUUID(),
): ReviewState {
  return {
    name: result.name,
    categoryId: result.categoryId ?? null,
    deadline: result.deadline ?? null,
    stages: result.stages.map((stage) => ({
      id: newId(),
      name: stage.name,
      estWeeks: stage.estWeeks,
      tasks: stage.tasks.map((task) => ({
        id: newId(),
        title: task.title,
        weight: task.weight,
        checked: true,
      })),
    })),
  };
}

function mapTask(
  state: ReviewState,
  taskId: string,
  fn: (task: ReviewTask) => ReviewTask,
): ReviewState {
  return {
    ...state,
    stages: state.stages.map((stage) =>
      stage.tasks.some((t) => t.id === taskId)
        ? {
            ...stage,
            tasks: stage.tasks.map((t) => (t.id === taskId ? fn(t) : t)),
          }
        : stage,
    ),
  };
}

function mapStage(
  state: ReviewState,
  stageId: string,
  fn: (stage: ReviewStage) => ReviewStage,
): ReviewState {
  return {
    ...state,
    stages: state.stages.map((s) => (s.id === stageId ? fn(s) : s)),
  };
}

/** Ids das tarefas de cada etapa, na ordem mostrada (para o dnd-kit). */
export function reviewColumns(state: ReviewState): Columns {
  return Object.fromEntries(
    state.stages.map((s) => [s.id, s.tasks.map((t) => t.id)]),
  );
}

/** Redistribui as tarefas conforme as colunas (ids desconhecidos são ignorados). */
function applyReviewColumns(state: ReviewState, columns: Columns): ReviewState {
  const byId = new Map(
    state.stages.flatMap((s) => s.tasks.map((t) => [t.id, t] as const)),
  );
  const placed = new Set(Object.values(columns).flat());
  return {
    ...state,
    stages: state.stages.map((stage) => {
      const ids = columns[stage.id];
      // Etapa fora das colunas: fica com as tarefas que não foram para outra.
      if (!ids)
        return {
          ...stage,
          tasks: stage.tasks.filter((t) => !placed.has(t.id)),
        };
      return { ...stage, tasks: ids.flatMap((id) => byId.get(id) ?? []) };
    }),
  };
}

export function reviewReducer(
  state: ReviewState,
  action: ReviewAction,
): ReviewState {
  switch (action.type) {
    case "setName":
      return { ...state, name: action.name };
    case "setDeadline":
      return { ...state, deadline: action.deadline };
    case "renameStage":
      return mapStage(state, action.stageId, (s) => ({
        ...s,
        name: action.name,
      }));
    case "addStage":
      return {
        ...state,
        stages: [
          ...state.stages,
          { id: action.id, name: action.name, estWeeks: null, tasks: [] },
        ],
      };
    case "removeStage":
      return {
        ...state,
        stages: state.stages.filter((s) => s.id !== action.stageId),
      };
    case "moveStage": {
      const ids = reorderIds(
        state.stages.map((s) => s.id),
        action.activeId,
        action.overId,
      );
      return {
        ...state,
        stages: ids.flatMap(
          (id) => state.stages.find((s) => s.id === id) ?? [],
        ),
      };
    }
    case "toggleTask":
      return mapTask(state, action.taskId, (t) => ({
        ...t,
        checked: action.checked,
      }));
    case "renameTask":
      return mapTask(state, action.taskId, (t) => ({
        ...t,
        title: action.title,
      }));
    case "setWeight":
      return mapTask(state, action.taskId, (t) => ({
        ...t,
        weight: action.weight,
      }));
    case "addTask":
      return mapStage(state, action.stageId, (s) => ({
        ...s,
        tasks: [
          ...s.tasks,
          { id: action.id, title: action.title, weight: 1, checked: true },
        ],
      }));
    case "removeTask":
      return {
        ...state,
        stages: state.stages.map((s) => ({
          ...s,
          tasks: s.tasks.filter((t) => t.id !== action.taskId),
        })),
      };
    case "moveTask": {
      const columns = reviewColumns(state);
      if (!columns[action.toStageId]) return state;
      for (const key of Object.keys(columns))
        columns[key] = columns[key].filter((id) => id !== action.taskId);
      const target = columns[action.toStageId];
      const index = Math.max(0, Math.min(action.index, target.length));
      target.splice(index, 0, action.taskId);
      return applyReviewColumns(state, columns);
    }
    case "setColumns":
      return applyReviewColumns(state, action.columns);
  }
}

/** Etapas e tarefas que vão para o projeto: marcadas, com texto. */
function includedStages(state: ReviewState) {
  return state.stages.map((stage) => ({
    stage,
    tasks: stage.tasks.filter((t) => t.checked && t.title.trim() !== ""),
  }));
}

/**
 * Estrutura que será criada: sem tarefas desmarcadas (ou sem texto), e sem as
 * etapas que ficaram sem nenhuma tarefa.
 */
export function reviewToStructure(state: ReviewState): StructureInput {
  return {
    name: state.name.trim(),
    categoryId: state.categoryId,
    deadline: state.deadline,
    stages: includedStages(state)
      .filter(({ tasks }) => tasks.length > 0)
      .map(({ stage, tasks }) => ({
        name: stage.name.trim() || "Etapa sem nome",
        estWeeks: stage.estWeeks,
        tasks: tasks.map((t) => ({ title: t.title.trim(), weight: t.weight })),
      })),
  };
}

/** O que a pessoa vê e pode mudar na revisão (sem os ids locais). */
function reviewSnapshot(state: ReviewState): string {
  return JSON.stringify({
    name: state.name,
    deadline: state.deadline,
    stages: state.stages.map((s) => ({
      name: s.name,
      tasks: s.tasks.map((t) => [t.title, t.weight, t.checked]),
    })),
  });
}

/**
 * A revisão mudou em relação à sugestão da IA? (nome, prazo, etapas, tarefas,
 * pesos, marcações ou ordem). Usado para confirmar antes de "Pedir outra versão".
 */
export function reviewIsEdited(
  state: ReviewState,
  result: BreakdownResult,
): boolean {
  return (
    reviewSnapshot(state) !==
    reviewSnapshot(reviewFromBreakdown(result, () => ""))
  );
}

export type ReviewSummary = {
  stages: number;
  /** Tarefas marcadas que serão criadas. */
  tasks: number;
  /** Todas as tarefas com texto, marcadas ou não (o "de N" do resumo). */
  totalTasks: number;
  /** Soma das semanas estimadas das etapas que ficam. */
  weeks: number;
  /** Etapas que ficaram sem tarefa marcada e não serão criadas. */
  droppedStages: string[];
};

export function reviewSummary(state: ReviewState): ReviewSummary {
  const included = includedStages(state);
  const kept = included.filter(({ tasks }) => tasks.length > 0);
  return {
    stages: kept.length,
    tasks: kept.reduce((sum, { tasks }) => sum + tasks.length, 0),
    totalTasks: state.stages.reduce(
      (sum, stage) =>
        sum + stage.tasks.filter((t) => t.title.trim() !== "").length,
      0,
    ),
    weeks: kept.reduce((sum, { stage }) => sum + (stage.estWeeks ?? 0), 0),
    droppedStages: included
      .filter(({ tasks }) => tasks.length === 0)
      .map(({ stage }) => stage.name.trim() || "Etapa sem nome"),
  };
}
