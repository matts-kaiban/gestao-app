import { describe, expect, it } from "vitest";
import {
  buildClassifyPrompt,
  MAX_QUESTIONS,
  sanitizeClassifyResult,
} from "@/lib/ai/prompts/classify";
import { SYSTEM_PROMPT } from "@/lib/ai/prompts/system";
import type { ClassifyResult } from "@/lib/ai/schemas";

const projects = [
  {
    id: "p-ativo",
    name: "Site da Alfamarine",
    status: "active",
    ai_disabled: false,
  },
  {
    id: "p-sigiloso",
    name: "Cliente Sigiloso",
    status: "active",
    ai_disabled: true,
  },
  {
    id: "p-pausado",
    name: "Curso de violão",
    status: "paused",
    ai_disabled: false,
  },
];
const categories = [
  { id: "c-freela", name: "Freela" },
  { id: "c-pessoal", name: "Pessoal" },
];

describe("SYSTEM_PROMPT", () => {
  it("é em pt-BR e explica pesos, tarefa × projeto, perguntas e JSON", () => {
    expect(SYSTEM_PROMPT).toMatch(/leve = 1/);
    expect(SYSTEM_PROMPT).toMatch(/média = 2/);
    expect(SYSTEM_PROMPT).toMatch(/pesada = 3/);
    expect(SYSTEM_PROMPT).toMatch(/tarefa simples/i);
    expect(SYSTEM_PROMPT).toMatch(/projeto complexo/i);
    expect(SYSTEM_PROMPT).toMatch(/mudam a quebra/i);
    expect(SYSTEM_PROMPT).toMatch(/JSON/);
  });
});

describe("buildClassifyPrompt", () => {
  const built = buildClassifyPrompt({
    text: "criar um novo site para a Alfamarine",
    projects,
    categories,
  });

  it("inclui o texto do item, os projetos ativos e as categorias", () => {
    expect(built.prompt).toContain("criar um novo site para a Alfamarine");
    expect(built.prompt).toContain("Site da Alfamarine");
    expect(built.prompt).toContain("p-ativo");
    expect(built.prompt).toContain("Freela");
    expect(built.prompt).toContain("c-pessoal");
  });

  it("nunca inclui projeto ai_disabled (TRD 5.4)", () => {
    expect(built.prompt).not.toContain("Cliente Sigiloso");
    expect(built.prompt).not.toContain("p-sigiloso");
    expect(JSON.stringify(built.context)).not.toContain("p-sigiloso");
  });

  it("deixa de fora projetos que não estão ativos", () => {
    expect(built.prompt).not.toContain("Curso de violão");
  });

  it("devolve o contexto enviado (para gravar em ai_suggestions)", () => {
    expect(built.context).toEqual({
      text: "criar um novo site para a Alfamarine",
      projects: [{ id: "p-ativo", name: "Site da Alfamarine" }],
      categories: [
        { id: "c-freela", name: "Freela" },
        { id: "c-pessoal", name: "Pessoal" },
      ],
    });
  });

  it("pede no máximo 3 perguntas e usa o system prompt comum", () => {
    expect(MAX_QUESTIONS).toBe(3);
    expect(built.prompt).toMatch(/no máximo 3 perguntas/);
    expect(built.system).toBe(SYSTEM_PROMPT);
  });

  it("sem projetos nem categorias, avisa que não há", () => {
    const empty = buildClassifyPrompt({
      text: "comprar pão",
      projects: [],
      categories: [],
    });
    expect(empty.prompt).toMatch(/nenhum projeto ativo/i);
    expect(empty.prompt).toMatch(/nenhuma categoria/i);
  });
});

describe("sanitizeClassifyResult", () => {
  const context = buildClassifyPrompt({
    text: "x",
    projects,
    categories,
  }).context;
  const question = (id: string) => ({
    id,
    text: `Pergunta ${id}`,
    options: ["A"],
  });

  it("corta as perguntas em 3", () => {
    const result: ClassifyResult = {
      kind: "project",
      title: "Site",
      weight: 3,
      questions: ["a", "b", "c", "d", "e"].map(question),
    };
    expect(
      sanitizeClassifyResult(result, context).questions.map((q) => q.id),
    ).toEqual(["a", "b", "c"]);
  });

  it("mantém ids conhecidos e descarta projeto/categoria inventados ou bloqueados", () => {
    const ok = sanitizeClassifyResult(
      {
        kind: "task",
        title: "Ajustar rodapé",
        weight: 1,
        projectId: "p-ativo",
        categoryId: "c-freela",
        questions: [],
      },
      context,
    );
    expect(ok.projectId).toBe("p-ativo");
    expect(ok.categoryId).toBe("c-freela");

    const invented = sanitizeClassifyResult(
      {
        kind: "task",
        title: "Ajustar rodapé",
        weight: 1,
        projectId: "p-sigiloso",
        categoryId: "c-inventada",
        questions: [],
      },
      context,
    );
    expect(invented).not.toHaveProperty("projectId");
    expect(invented).not.toHaveProperty("categoryId");
  });
});
