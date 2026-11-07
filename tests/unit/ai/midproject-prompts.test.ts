import { describe, expect, it } from "vitest";
import { buildRegeneratePrompt } from "@/lib/ai/prompts/regenerate";
import {
  buildSplitTaskPrompt,
  MAX_SUGGESTED_TASKS,
  sanitizeTaskListResult,
} from "@/lib/ai/prompts/split-task";
import { buildStageTasksPrompt } from "@/lib/ai/prompts/stage-tasks";
import { SYSTEM_PROMPT } from "@/lib/ai/prompts/system";

describe("buildRegeneratePrompt", () => {
  const built = buildRegeneratePrompt({
    text: "criar um novo site para a Alfamarine",
    answers: { "Tem prazo?": "Fim de dezembro" },
    categories: [{ id: "c-freela", name: "Freela" }],
    today: "2026-11-06",
    learning: { references: [], habits: [] },
    previous: {
      name: "Site Alfamarine",
      stages: [
        {
          name: "Descoberta",
          estWeeks: 1,
          tasks: [{ title: "Briefing com o cliente", weight: 2 }],
        },
        { name: "Etapa nova", estWeeks: null, tasks: [] },
      ],
    },
  });

  it("mantém a ideia delimitada e as instruções da breakdown", () => {
    expect(built.prompt).toMatch(
      /<<<\ncriar um novo site para a Alfamarine\n>>>/,
    );
    expect(built.prompt).toContain("Fim de dezembro");
    expect(built.prompt).toMatch(/pequenas e acionáveis/i);
    expect(built.system).toBe(SYSTEM_PROMPT);
  });

  it("inclui a versão anterior, delimitada, e pede uma estrutura realmente diferente", () => {
    expect(built.prompt).toMatch(/versão anterior/i);
    expect(built.prompt).toMatch(
      /<<<\n[^]*Briefing com o cliente \(peso 2\)[^]*\n>>>/,
    );
    expect(built.prompt).toContain("Etapa nova");
    expect(built.prompt).toMatch(/diferente/i);
    // A versão anterior vem antes do "O que devolver".
    expect(built.prompt.indexOf("Briefing com o cliente")).toBeLessThan(
      built.prompt.indexOf("O que devolver"),
    );
  });

  it("grava a versão anterior no contexto", () => {
    expect(built.context.previous.name).toBe("Site Alfamarine");
    expect(built.context.text).toBe("criar um novo site para a Alfamarine");
  });
});

describe("buildSplitTaskPrompt", () => {
  const built = buildSplitTaskPrompt({
    projectName: "Site da Alfamarine",
    stageName: "Design",
    task: {
      title: "Montar a página inicial",
      weight: 3,
      description: "Usar o layout aprovado",
    },
    siblings: ["Wireframe", "Versão mobile"],
  });

  it("delimita o título e a descrição da tarefa", () => {
    expect(built.prompt).toMatch(/<<<\nMontar a página inicial\n>>>/);
    expect(built.prompt).toMatch(/<<<\nUsar o layout aprovado\n>>>/);
  });

  it("traz projeto, etapa, peso e as outras tarefas da etapa", () => {
    expect(built.prompt).toContain("Site da Alfamarine");
    expect(built.prompt).toContain("Design");
    expect(built.prompt).toMatch(/peso 3/);
    expect(built.prompt).toContain("Wireframe");
    expect(built.prompt).toMatch(/menores/i);
    expect(built.system).toBe(SYSTEM_PROMPT);
  });

  it("devolve o contexto enviado", () => {
    expect(built.context).toEqual({
      projectName: "Site da Alfamarine",
      stageName: "Design",
      task: {
        title: "Montar a página inicial",
        weight: 3,
        description: "Usar o layout aprovado",
      },
      siblings: ["Wireframe", "Versão mobile"],
    });
  });

  it("sem etapa nem descrição, avisa que não há", () => {
    const bare = buildSplitTaskPrompt({
      projectName: "P",
      stageName: null,
      task: { title: "T", weight: 2, description: null },
      siblings: [],
    });
    expect(bare.prompt).toMatch(/sem etapa/i);
    expect(bare.prompt).toMatch(/sem descrição/i);
  });
});

describe("sanitizeTaskListResult", () => {
  it("corta em MAX_SUGGESTED_TASKS tarefas", () => {
    const tasks = Array.from({ length: 12 }, (_, i) => ({
      title: `T${i}`,
      weight: 1 as const,
    }));
    expect(MAX_SUGGESTED_TASKS).toBe(8);
    expect(sanitizeTaskListResult({ tasks }).tasks).toHaveLength(8);
  });
});

describe("buildStageTasksPrompt", () => {
  const built = buildStageTasksPrompt({
    projectName: "Site da Alfamarine",
    stages: [
      {
        name: "Design",
        tasks: [
          { title: "Wireframe", done: true },
          { title: "Versão mobile", done: false },
        ],
      },
      { name: "Lançamento", tasks: [] },
    ],
    targetIndex: 1,
  });

  it("mostra todas as etapas e marca a etapa alvo", () => {
    expect(built.prompt).toContain("Site da Alfamarine");
    expect(built.prompt).toContain("Wireframe (concluída)");
    expect(built.prompt).toContain("Versão mobile");
    expect(built.prompt).toMatch(/Etapa alvo: “Lançamento”/);
    expect(built.prompt).toMatch(/não repita/i);
    expect(built.system).toBe(SYSTEM_PROMPT);
  });

  it("delimita os nomes escritos pela pessoa", () => {
    expect(built.prompt).toMatch(/<<<[^]*Wireframe[^]*>>>/);
  });

  it("devolve o contexto enviado", () => {
    expect(built.context.targetStage).toBe("Lançamento");
    expect(built.context.stages).toHaveLength(2);
  });
});
