import { describe, expect, it } from "vitest";
import {
  reviewColumns,
  reviewFromBreakdown,
  reviewReducer,
  reviewSummary,
  reviewToStructure,
  type ReviewState,
} from "@/lib/ai/review";
import type { BreakdownResult } from "@/lib/ai/schemas";

const result: BreakdownResult = {
  name: "Novo site",
  deadline: "2026-12-19",
  stages: [
    {
      name: "Descoberta",
      estWeeks: 1,
      tasks: [
        { title: "Briefing", weight: 2 },
        { title: "Mapa do site", weight: 2 },
      ],
    },
    {
      name: "Design",
      estWeeks: 2,
      tasks: [{ title: "Wireframe", weight: 3 }],
    },
  ],
};

function initial(): ReviewState {
  let n = 0;
  return reviewFromBreakdown(result, () => `id${n++}`);
}

const titles = (state: ReviewState) =>
  state.stages.map((s) => [s.name, s.tasks.map((t) => t.title)]);

describe("reviewFromBreakdown", () => {
  it("copia nome, prazo, etapas e tarefas, todas marcadas e com ids únicos", () => {
    const state = initial();
    expect(state.name).toBe("Novo site");
    expect(state.deadline).toBe("2026-12-19");
    expect(titles(state)).toEqual([
      ["Descoberta", ["Briefing", "Mapa do site"]],
      ["Design", ["Wireframe"]],
    ]);
    const ids = state.stages.flatMap((s) => [
      s.id,
      ...s.tasks.map((t) => t.id),
    ]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(state.stages.every((s) => s.tasks.every((t) => t.checked))).toBe(
      true,
    );
  });
});

describe("reviewReducer", () => {
  it("edita nome, prazo, etapa, título e peso", () => {
    let state = initial();
    const [s0] = state.stages;
    state = reviewReducer(state, { type: "setName", name: "Site Alfa" });
    state = reviewReducer(state, { type: "setDeadline", deadline: null });
    state = reviewReducer(state, {
      type: "renameStage",
      stageId: s0.id,
      name: "Imersão",
    });
    state = reviewReducer(state, {
      type: "renameTask",
      taskId: s0.tasks[0].id,
      title: "Briefing com o cliente",
    });
    state = reviewReducer(state, {
      type: "setWeight",
      taskId: s0.tasks[0].id,
      weight: 1,
    });
    expect(state.name).toBe("Site Alfa");
    expect(state.deadline).toBeNull();
    expect(state.stages[0].name).toBe("Imersão");
    expect(state.stages[0].tasks[0]).toMatchObject({
      title: "Briefing com o cliente",
      weight: 1,
    });
  });

  it("adiciona e remove etapas e tarefas", () => {
    let state = initial();
    state = reviewReducer(state, {
      type: "addStage",
      id: "nova",
      name: "Lançamento",
    });
    state = reviewReducer(state, {
      type: "addTask",
      stageId: "nova",
      id: "t-nova",
      title: "Publicar",
    });
    state = reviewReducer(state, {
      type: "removeTask",
      taskId: state.stages[0].tasks[1].id,
    });
    state = reviewReducer(state, {
      type: "removeStage",
      stageId: state.stages[1].id,
    });
    expect(titles(state)).toEqual([
      ["Descoberta", ["Briefing"]],
      ["Lançamento", ["Publicar"]],
    ]);
    expect(state.stages[1].tasks[0]).toMatchObject({
      weight: 1,
      checked: true,
    });
  });

  it("reordena etapas e move tarefas entre etapas pelas colunas", () => {
    let state = initial();
    const [s0, s1] = state.stages;
    state = reviewReducer(state, {
      type: "moveStage",
      activeId: s1.id,
      overId: s0.id,
    });
    expect(state.stages.map((s) => s.name)).toEqual(["Design", "Descoberta"]);

    const columns = reviewColumns(state);
    state = reviewReducer(state, {
      type: "setColumns",
      columns: {
        ...columns,
        [s1.id]: [s1.tasks[0].id, s0.tasks[1].id],
        [s0.id]: [s0.tasks[0].id],
      },
    });
    expect(titles(state)).toEqual([
      ["Design", ["Wireframe", "Mapa do site"]],
      ["Descoberta", ["Briefing"]],
    ]);
  });

  it("move uma tarefa para um índice de outra etapa", () => {
    let state = initial();
    const [s0, s1] = state.stages;
    state = reviewReducer(state, {
      type: "moveTask",
      taskId: s0.tasks[0].id,
      toStageId: s1.id,
      index: 0,
    });
    expect(titles(state)).toEqual([
      ["Descoberta", ["Mapa do site"]],
      ["Design", ["Briefing", "Wireframe"]],
    ]);
  });
});

describe("reviewToStructure e reviewSummary", () => {
  it("tira as tarefas desmarcadas e as etapas que ficaram sem nenhuma", () => {
    let state = initial();
    const design = state.stages[1];
    state = reviewReducer(state, {
      type: "toggleTask",
      taskId: state.stages[0].tasks[1].id,
      checked: false,
    });
    state = reviewReducer(state, {
      type: "toggleTask",
      taskId: design.tasks[0].id,
      checked: false,
    });

    expect(reviewToStructure(state)).toEqual({
      name: "Novo site",
      categoryId: null,
      deadline: "2026-12-19",
      stages: [
        {
          name: "Descoberta",
          estWeeks: 1,
          tasks: [{ title: "Briefing", weight: 2 }],
        },
      ],
    });
    expect(reviewSummary(state)).toEqual({
      stages: 1,
      tasks: 1,
      totalTasks: 3,
      weeks: 1,
      droppedStages: ["Design"],
    });
  });

  it("apara espaços e ignora tarefas e etapas sem texto", () => {
    let state = initial();
    state = reviewReducer(state, { type: "setName", name: "  Site  " });
    state = reviewReducer(state, {
      type: "renameTask",
      taskId: state.stages[0].tasks[0].id,
      title: "   ",
    });
    const structure = reviewToStructure(state);
    expect(structure.name).toBe("Site");
    expect(structure.stages[0].tasks.map((t) => t.title)).toEqual([
      "Mapa do site",
    ]);
  });

  it("resumo inicial: etapas, tarefas e semanas somadas", () => {
    expect(reviewSummary(initial())).toEqual({
      stages: 2,
      tasks: 3,
      totalTasks: 3,
      weeks: 3,
      droppedStages: [],
    });
  });
});
