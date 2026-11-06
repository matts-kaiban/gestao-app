import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  AI_ROUTES,
  breakdownSchema,
  classifySchema,
  resumeNoteSchema,
  routeSchemas,
  taskListSchema,
} from "@/lib/ai/schemas";

const stage = (tasks: unknown[]) => ({ name: "Etapa", estWeeks: 1, tasks });

function fixture(route: string): unknown {
  const file = path.resolve("tests", "fixtures", "ai", `${route}.json`);
  return JSON.parse(readFileSync(file, "utf8"));
}

describe("breakdownSchema", () => {
  it("aceita uma quebra válida", () => {
    const parsed = breakdownSchema.safeParse({
      name: "Site",
      stages: [stage([{ title: "Briefing", weight: 2 }])],
    });
    expect(parsed.success).toBe(true);
  });

  it("rejeita etapa sem tarefas", () => {
    expect(
      breakdownSchema.safeParse({ name: "Site", stages: [stage([])] }).success,
    ).toBe(false);
  });

  it("rejeita peso 4", () => {
    expect(
      breakdownSchema.safeParse({
        name: "Site",
        stages: [stage([{ title: "Briefing", weight: 4 }])],
      }).success,
    ).toBe(false);
  });

  it("rejeita projeto sem etapas", () => {
    expect(
      breakdownSchema.safeParse({ name: "Site", stages: [] }).success,
    ).toBe(false);
  });

  it("aceita prazo YYYY-MM-DD e rejeita outros formatos", () => {
    const base = { name: "Site", stages: [stage([{ title: "A", weight: 1 }])] };
    expect(
      breakdownSchema.safeParse({ ...base, deadline: "2026-12-19" }).success,
    ).toBe(true);
    expect(
      breakdownSchema.safeParse({ ...base, deadline: "19/12/2026" }).success,
    ).toBe(false);
  });

  it("trata null nos campos opcionais como ausente", () => {
    const parsed = breakdownSchema.parse({
      name: "Site",
      categoryId: null,
      deadline: null,
      stages: [stage([{ title: "A", weight: 1 }])],
    });
    expect(parsed.categoryId).toBeUndefined();
    expect(parsed.deadline).toBeUndefined();
  });
});

describe("classifySchema", () => {
  it("aceita tarefa simples sem perguntas", () => {
    const parsed = classifySchema.parse({
      kind: "task",
      title: "Pagar o boleto",
      weight: 1,
      projectId: null,
      questions: [],
    });
    expect(parsed).toEqual({
      kind: "task",
      title: "Pagar o boleto",
      weight: 1,
      questions: [],
    });
  });

  it("rejeita tipo desconhecido e título vazio", () => {
    const base = { kind: "task", title: "A", weight: 1, questions: [] };
    expect(classifySchema.safeParse({ ...base, kind: "idea" }).success).toBe(
      false,
    );
    expect(classifySchema.safeParse({ ...base, title: "" }).success).toBe(
      false,
    );
  });
});

describe("taskListSchema e resumeNoteSchema", () => {
  it("rejeita lista vazia e peso 0", () => {
    expect(taskListSchema.safeParse({ tasks: [] }).success).toBe(false);
    expect(
      taskListSchema.safeParse({ tasks: [{ title: "A", weight: 0 }] }).success,
    ).toBe(false);
  });

  it("rejeita nota vazia", () => {
    expect(resumeNoteSchema.safeParse({ text: "" }).success).toBe(false);
  });
});

describe("fixtures de tests/fixtures/ai", () => {
  it.each(AI_ROUTES)("%s.json passa no esquema da rota", (route) => {
    const parsed = routeSchemas[route].safeParse(fixture(route));
    expect(parsed.error?.issues).toBeUndefined();
    expect(parsed.success).toBe(true);
  });

  it("classify.json tem 5 perguntas (para testar o corte em 3)", () => {
    expect(classifySchema.parse(fixture("classify")).questions).toHaveLength(5);
  });

  it("breakdown.json é o site da Alfamarine com 5 etapas", () => {
    const parsed = breakdownSchema.parse(fixture("breakdown"));
    expect(parsed.stages.map((s) => s.name)).toEqual([
      "Descoberta",
      "Design",
      "Conteúdo",
      "Desenvolvimento",
      "Lançamento",
    ]);
  });
});
