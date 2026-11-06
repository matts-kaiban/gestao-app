import { describe, expect, it } from "vitest";
import {
  buildBreakdownPrompt,
  sanitizeBreakdownResult,
} from "@/lib/ai/prompts/breakdown";
import { SYSTEM_PROMPT } from "@/lib/ai/prompts/system";
import type { BreakdownResult } from "@/lib/ai/schemas";

const categories = [
  { id: "c-freela", name: "Freela" },
  { id: "c-pessoal", name: "Pessoal" },
];

const built = buildBreakdownPrompt({
  text: "criar um novo site para a Alfamarine",
  answers: {
    "É freela ou projeto seu?": "Freela",
    "Tem prazo?": "Fim de dezembro",
  },
  categories,
  categoryId: "c-freela",
  today: "2026-11-06",
  learning: {
    references: [
      {
        name: "Site da Padaria",
        stages: [
          {
            name: "Descoberta",
            tasks: [{ title: "Briefing com o cliente", weight: 2 }],
          },
        ],
      },
      {
        name: "Cliente Sigiloso",
        ai_disabled: true,
        stages: [
          { name: "Segredo", tasks: [{ title: "Tarefa secreta", weight: 1 }] },
        ],
      },
    ],
    habits: ["costuma remover 'Formulário de contato'"],
    template: {
      name: "Modelo de site",
      stages: [
        {
          name: "Kickoff",
          estWeeks: 1,
          tasks: [{ title: "Reunião de kickoff", weight: 1 }],
        },
      ],
    },
  },
});

describe("buildBreakdownPrompt", () => {
  it("delimita o texto da ideia com <<< >>>", () => {
    expect(built.prompt).toMatch(
      /<<<\ncriar um novo site para a Alfamarine\n>>>/,
    );
  });

  it("inclui as respostas às perguntas", () => {
    expect(built.prompt).toContain("É freela ou projeto seu?");
    expect(built.prompt).toContain("Freela");
    expect(built.prompt).toContain("Fim de dezembro");
  });

  it("inclui as referências com etapas, tarefas e pesos, e os hábitos", () => {
    expect(built.prompt).toContain("Site da Padaria");
    expect(built.prompt).toContain("Briefing com o cliente");
    expect(built.prompt).toMatch(/Briefing com o cliente \(peso 2\)/);
    expect(built.prompt).toContain("costuma remover 'Formulário de contato'");
    expect(built.prompt).toMatch(/sem copiar/i);
  });

  it("usa o modelo como base principal quando existe", () => {
    expect(built.prompt).toContain("Reunião de kickoff");
    expect(built.prompt).toMatch(/modelo/i);
  });

  it("nunca inclui projeto ai_disabled (TRD 5.4)", () => {
    expect(built.prompt).not.toContain("Cliente Sigiloso");
    expect(built.prompt).not.toContain("Tarefa secreta");
    expect(JSON.stringify(built.context)).not.toContain("Cliente Sigiloso");
  });

  it("traz categorias, a categoria sugerida, a data de hoje e o system prompt comum", () => {
    expect(built.prompt).toContain("c-freela: Freela");
    expect(built.prompt).toContain("2026-11-06");
    expect(built.prompt).toMatch(/pequenas e acionáveis/i);
    expect(built.system).toBe(SYSTEM_PROMPT);
  });

  it("sem histórico nem respostas, pede uma quebra genérica de boas práticas", () => {
    const empty = buildBreakdownPrompt({
      text: "aprender violão",
      answers: {},
      categories: [],
      today: "2026-11-06",
      learning: { references: [], habits: [] },
    });
    expect(empty.prompt).toMatch(/boas práticas/i);
    expect(empty.prompt).toMatch(/nenhuma resposta/i);
    expect(empty.prompt).not.toMatch(/Modelo escolhido/);
  });
});

describe("sanitizeBreakdownResult", () => {
  const result: BreakdownResult = {
    name: "Site",
    categoryId: "c-inventada",
    stages: [{ name: "A", estWeeks: 1, tasks: [{ title: "x", weight: 1 }] }],
  };

  it("descarta categoria fora da lista e mantém a conhecida", () => {
    expect(sanitizeBreakdownResult(result, built.context)).not.toHaveProperty(
      "categoryId",
    );
    expect(
      sanitizeBreakdownResult(
        { ...result, categoryId: "c-pessoal" },
        built.context,
      ).categoryId,
    ).toBe("c-pessoal");
  });
});
