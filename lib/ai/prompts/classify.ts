import type { ClassifyResult } from "../schemas";
import { SYSTEM_PROMPT } from "./system";

/** IA3: no máximo 3 perguntas de um clique. */
export const MAX_QUESTIONS = 3;

export type ClassifyProjectInput = {
  id: string;
  name: string;
  status: string;
  ai_disabled: boolean;
};

export type ClassifyContext = {
  text: string;
  projects: { id: string; name: string }[];
  categories: { id: string; name: string }[];
};

/**
 * Monta o prompt do `classify`. Só entram projetos ativos sem `ai_disabled`
 * (TRD 5.4), mesmo que a consulta já tenha filtrado. Função pura.
 */
export function buildClassifyPrompt(input: {
  text: string;
  projects: ClassifyProjectInput[];
  categories: { id: string; name: string }[];
}): { system: string; prompt: string; context: ClassifyContext } {
  const context: ClassifyContext = {
    text: input.text,
    projects: input.projects
      .filter((p) => p.status === "active" && !p.ai_disabled)
      .map((p) => ({ id: p.id, name: p.name })),
    categories: input.categories.map((c) => ({ id: c.id, name: c.name })),
  };

  const projectLines = context.projects.length
    ? context.projects.map((p) => `- ${p.id}: ${p.name}`).join("\n")
    : "(nenhum projeto ativo)";
  const categoryLines = context.categories.length
    ? context.categories.map((c) => `- ${c.id}: ${c.name}`).join("\n")
    : "(nenhuma categoria)";

  const prompt = `Classifique o item da caixa de entrada abaixo.

Item (texto escrito pela pessoa, entre as marcas):
<<<
${context.text}
>>>

Projetos ativos (id: nome):
${projectLines}

Categorias (id: nome):
${categoryLines}

O que devolver:
- kind: "task" se for uma tarefa simples; "project" se for um projeto complexo.
- title: título limpo e curto, sem "preciso", "lembrar de" etc.
- weight: 1, 2 ou 3 (para projeto, o tamanho geral).
- projectId: só se for tarefa e pertencer claramente a um projeto ativo da lista.
- categoryId: só se uma categoria da lista combinar claramente.
- questions: para projeto, no máximo 3 perguntas, e só as que mudam a quebra em etapas; cada uma com id curto (ex.: "prazo"), texto e opções. Para tarefa simples, [].`;

  return { system: SYSTEM_PROMPT, prompt, context };
}

/**
 * Limpa a saída do modelo: corta as perguntas em 3 e descarta `projectId` ou
 * `categoryId` que não estavam na lista enviada (inventados ou bloqueados).
 */
export function sanitizeClassifyResult(
  result: ClassifyResult,
  context: ClassifyContext,
): ClassifyResult {
  const { projectId, categoryId, ...rest } = result;
  const clean: ClassifyResult = {
    ...rest,
    questions: result.questions.slice(0, MAX_QUESTIONS),
  };
  if (projectId && context.projects.some((p) => p.id === projectId))
    clean.projectId = projectId;
  if (categoryId && context.categories.some((c) => c.id === categoryId))
    clean.categoryId = categoryId;
  return clean;
}
