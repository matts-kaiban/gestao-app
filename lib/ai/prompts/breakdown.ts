import type { StructureInput } from "@/lib/data/projects";
import type { LearningContext, LearningReference } from "../context";
import type { BreakdownResult } from "../schemas";
import { SYSTEM_PROMPT } from "./system";

/** Tamanho máximo de cada pergunta e de cada resposta enviada à `breakdown`. */
export const MAX_ANSWER_LENGTH = 200;

/** Referência recebida pelo builder; `ai_disabled` nunca chega ao prompt. */
export type BreakdownReferenceInput = LearningReference & {
  ai_disabled?: boolean;
};

export type BreakdownPromptInput = {
  /** Texto do item da caixa de entrada (ideia). */
  text: string;
  /** Pergunta → resposta (no máximo 3). */
  answers: Record<string, string>;
  categories: { id: string; name: string }[];
  /** Categoria já sugerida no `classify`, se houver. */
  categoryId?: string | null;
  /** Hoje em America/Sao_Paulo (`YYYY-MM-DD`), para a IA calcular prazos. */
  today: string;
  learning: Omit<LearningContext, "references"> & {
    references: BreakdownReferenceInput[];
  };
};

/** O que foi enviado à IA (vai para `ai_suggestions.input_json`). */
export type BreakdownContext = {
  text: string;
  answers: Record<string, string>;
  categories: { id: string; name: string }[];
  categoryId: string | null;
  today: string;
  references: LearningReference[];
  habits: string[];
  template: StructureInput | null;
};

/** Etapas e tarefas (com peso e semanas) em linhas, para o prompt. */
export function structureLines(
  stages: {
    name: string;
    estWeeks?: number | null;
    tasks: { title: string; weight: number }[];
  }[],
): string {
  return stages
    .map((stage) => {
      const weeks = stage.estWeeks ? ` (~${stage.estWeeks} sem.)` : "";
      const tasks = stage.tasks.length
        ? stage.tasks
            .map((t) => `    - ${t.title} (peso ${t.weight})`)
            .join("\n")
        : "    (sem tarefas)";
      return `  Etapa: ${stage.name}${weeks}\n${tasks}`;
    })
    .join("\n");
}

/**
 * Monta o prompt da `breakdown` (IA4, IA5, IA7, IA8). Função pura: o texto da
 * ideia e as respostas vão delimitados; referências marcadas `ai_disabled`
 * ficam de fora mesmo que cheguem aqui (TRD 5.4). `extraSections` entram logo
 * antes de "O que devolver" (a `regenerate` põe ali a versão anterior).
 */
export function buildBreakdownPrompt(
  input: BreakdownPromptInput,
  extraSections: string[] = [],
): {
  system: string;
  prompt: string;
  context: BreakdownContext;
} {
  const categories = input.categories.map((c) => ({ id: c.id, name: c.name }));
  const categoryId =
    input.categoryId && categories.some((c) => c.id === input.categoryId)
      ? input.categoryId
      : null;
  const context: BreakdownContext = {
    text: input.text,
    answers: { ...input.answers },
    categories,
    categoryId,
    today: input.today,
    references: input.learning.references
      .filter((r) => !r.ai_disabled)
      .map((r) => ({ name: r.name, stages: r.stages })),
    habits: [...input.learning.habits],
    template: input.learning.template ?? null,
  };

  const answers = Object.entries(context.answers);
  const answerLines = answers.length
    ? answers.map(([q, a]) => `- ${q}\n  <<<\n  ${a}\n  >>>`).join("\n")
    : "(nenhuma resposta: a pessoa pulou as perguntas)";
  const categoryLines = categories.length
    ? categories.map((c) => `- ${c.id}: ${c.name}`).join("\n")
    : "(nenhuma categoria)";
  const suggested = categoryId
    ? `\nCategoria já escolhida: ${categoryId}. Use esse categoryId.\n`
    : "";

  const references = context.references.length
    ? `Projetos anteriores dela (referência). Inspire-se no jeito de quebrar, sem copiar: adapte à ideia atual, porque cada projeto pode seguir um método diferente.\n${context.references
        .map((r) => `Projeto: ${r.name}\n${structureLines(r.stages)}`)
        .join("\n\n")}`
    : "Sem projetos anteriores parecidos: faça uma quebra genérica, baseada em boas práticas desse tipo de trabalho.";
  const habits = context.habits.length
    ? `Hábitos de edição dela (respeite quando fizer sentido):\n${context.habits
        .map((h) => `- ${h}`)
        .join("\n")}`
    : "";
  const template = context.template
    ? `Modelo escolhido (base principal): siga esta estrutura e só adapte à ideia.\n${structureLines(context.template.stages)}`
    : "";

  const prompt = [
    `Quebre a ideia abaixo em etapas e tarefas. Hoje é ${context.today}.`,
    `Ideia (texto escrito pela pessoa, entre as marcas):\n<<<\n${context.text}\n>>>`,
    `Respostas às perguntas:\n${answerLines}`,
    `Categorias (id: nome):\n${categoryLines}${suggested}`,
    template,
    references,
    habits,
    ...extraSections,
    `O que devolver:
- name: nome curto e claro do projeto.
- categoryId: só um id da lista de categorias, se combinar; senão, deixe de fora.
- deadline: só se houver prazo (resposta ou ideia), no formato YYYY-MM-DD, depois de hoje.
- stages: etapas em ordem, cada uma com estWeeks (semanas estimadas, maior que zero) e tasks.
- tasks: pequenas e acionáveis, começando com verbo, cada uma cabendo em uma sessão de trabalho, com weight 1, 2 ou 3.
- Entre 3 e 7 etapas, com 2 a 6 tarefas cada, salvo se a ideia pedir outra coisa.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  return { system: SYSTEM_PROMPT, prompt, context };
}

/** Descarta `categoryId` que não estava na lista enviada (inventado). */
export function sanitizeBreakdownResult(
  result: BreakdownResult,
  context: Pick<BreakdownContext, "categories">,
): BreakdownResult {
  const { categoryId, ...rest } = result;
  if (categoryId && context.categories.some((c) => c.id === categoryId))
    return { ...rest, categoryId };
  return rest;
}
