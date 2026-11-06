import { describe, expect, it } from "vitest";
import { diffStructures, normalizeTitle } from "@/lib/ai/edits";
import type { BreakdownResult } from "@/lib/ai/schemas";
import type { StructureInput } from "@/lib/data/projects";

const output: BreakdownResult = {
  name: "Novo site",
  stages: [
    {
      name: "Descoberta",
      estWeeks: 1,
      tasks: [
        { title: "Briefing com o cliente", weight: 2 },
        { title: "Analisar o site atual", weight: 1 },
        { title: "Definir mapa do site", weight: 2 },
      ],
    },
    {
      name: "Desenvolvimento",
      estWeeks: 2,
      tasks: [
        { title: "Montar as páginas", weight: 3 },
        { title: "Formulário de contato", weight: 1 },
      ],
    },
  ],
};

describe("normalizeTitle", () => {
  it("ignora maiúsculas, acentos e espaços extras", () => {
    expect(normalizeTitle("  Formulário   de CONTATO ")).toBe(
      "formulario de contato",
    );
  });
});

describe("diffStructures", () => {
  it("detecta 1 removida, 1 adicionada e 1 renomeada (mesma posição, título diferente)", () => {
    const final: StructureInput = {
      name: "Novo site",
      stages: [
        {
          name: "Descoberta",
          tasks: [
            { title: "Briefing com o cliente", weight: 2 },
            // mesma posição de "Analisar o site atual", título diferente
            { title: "Auditar o site atual", weight: 1 },
            { title: "Definir mapa do site", weight: 2 },
            // nova, no fim da etapa
            { title: "Benchmark de concorrentes", weight: 1 },
          ],
        },
        {
          name: "Desenvolvimento",
          // "Formulário de contato" foi removida
          tasks: [{ title: "Montar as páginas", weight: 3 }],
        },
      ],
    };
    expect(diffStructures(output, final)).toEqual({
      removed: ["Formulário de contato"],
      added: ["Benchmark de concorrentes"],
      renamed: [{ from: "Analisar o site atual", to: "Auditar o site atual" }],
    });
  });

  it("sem diferença de maiúsculas e acentos, nada mudou", () => {
    const final: StructureInput = {
      name: "Novo site",
      stages: [
        {
          name: "Descoberta",
          tasks: [
            { title: "briefing com o CLIENTE", weight: 2 },
            { title: "Analisar o site atual", weight: 1 },
            { title: "Definir mapa do site", weight: 2 },
          ],
        },
        {
          name: "Desenvolvimento",
          tasks: [
            { title: "Montar as paginas", weight: 3 },
            { title: "Formulario de contato", weight: 1 },
          ],
        },
      ],
    };
    expect(diffStructures(output, final)).toEqual({
      removed: [],
      added: [],
      renamed: [],
    });
  });

  it("mover uma tarefa para outra etapa ou reordenar não é edição", () => {
    const final: StructureInput = {
      name: "Novo site",
      stages: [
        {
          name: "Descoberta",
          tasks: [
            { title: "Definir mapa do site", weight: 2 },
            { title: "Briefing com o cliente", weight: 2 },
          ],
        },
        {
          name: "Desenvolvimento",
          tasks: [
            { title: "Analisar o site atual", weight: 1 },
            { title: "Montar as páginas", weight: 3 },
            { title: "Formulário de contato", weight: 1 },
          ],
        },
      ],
    };
    expect(diffStructures(output, final)).toEqual({
      removed: [],
      added: [],
      renamed: [],
    });
  });

  it("etapa removida conta as tarefas dela como removidas; etapa nova, como adicionadas", () => {
    const final: StructureInput = {
      name: "Novo site",
      stages: [
        output.stages[0],
        {
          name: "Lançamento",
          tasks: [{ title: "Publicar o site", weight: 1 }],
        },
      ],
    };
    expect(diffStructures(output, final)).toEqual({
      removed: ["Montar as páginas", "Formulário de contato"],
      added: ["Publicar o site"],
      renamed: [],
    });
  });

  it("etapa renomeada continua sendo comparada pela posição", () => {
    const final: StructureInput = {
      name: "Novo site",
      stages: [
        output.stages[0],
        {
          name: "Construção",
          tasks: [
            { title: "Montar as páginas", weight: 3 },
            { title: "Formulário de orçamento", weight: 1 },
          ],
        },
      ],
    };
    expect(diffStructures(output, final)).toEqual({
      removed: [],
      added: [],
      renamed: [
        { from: "Formulário de contato", to: "Formulário de orçamento" },
      ],
    });
  });
});
