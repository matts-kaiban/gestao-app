import { describe, expect, it } from "vitest";
import {
  reviewFromBreakdown,
  reviewIsEdited,
  reviewReducer,
} from "@/lib/ai/review";
import type { BreakdownResult } from "@/lib/ai/schemas";
import { checkedTaskList, taskListReviewFrom } from "@/lib/ai/task-list-review";

const result: BreakdownResult = {
  name: "Novo site",
  stages: [
    {
      name: "Descoberta",
      estWeeks: 1,
      tasks: [
        { title: "Briefing", weight: 2 },
        { title: "Mapa do site", weight: 1 },
      ],
    },
  ],
};

describe("reviewIsEdited", () => {
  it("é falso logo depois da sugestão e verdadeiro depois de qualquer edição", () => {
    let n = 0;
    const state = reviewFromBreakdown(result, () => `id${n++}`);
    expect(reviewIsEdited(state, result)).toBe(false);

    const renamed = reviewReducer(state, { type: "setName", name: "Outro" });
    expect(reviewIsEdited(renamed, result)).toBe(true);

    const unchecked = reviewReducer(state, {
      type: "toggleTask",
      taskId: state.stages[0].tasks[0].id,
      checked: false,
    });
    expect(reviewIsEdited(unchecked, result)).toBe(true);

    const weighted = reviewReducer(state, {
      type: "setWeight",
      taskId: state.stages[0].tasks[1].id,
      weight: 3,
    });
    expect(reviewIsEdited(weighted, result)).toBe(true);
  });
});

describe("revisão de lista de tarefas (dividir / sugerir para a etapa)", () => {
  it("começa com tudo marcado e devolve só as marcadas, com texto, sem espaços nas pontas", () => {
    let n = 0;
    const items = taskListReviewFrom(
      {
        tasks: [
          { title: "Listar as seções", weight: 1 },
          { title: "Montar o HTML", weight: 2 },
          { title: "Revisar", weight: 1 },
        ],
      },
      () => `t${n++}`,
    );
    expect(items.map((i) => [i.id, i.checked])).toEqual([
      ["t0", true],
      ["t1", true],
      ["t2", true],
    ]);

    const edited = items.map((item) =>
      item.id === "t0"
        ? { ...item, title: "  Listar as seções da home  ", weight: 2 as const }
        : item.id === "t1"
          ? { ...item, checked: false }
          : { ...item, title: "   " },
    );
    expect(checkedTaskList(edited)).toEqual([
      { title: "Listar as seções da home", weight: 2 },
    ]);
  });
});
