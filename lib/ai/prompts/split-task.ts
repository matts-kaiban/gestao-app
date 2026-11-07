import type { TaskListResult } from "../schemas";
import { SYSTEM_PROMPT } from "./system";

/** No máximo tantas tarefas sugeridas por chamada (dividir ou sugerir para a etapa). */
export const MAX_SUGGESTED_TASKS = 8;
/** A descrição da tarefa vai cortada: o contexto fica pequeno. */
export const MAX_DESCRIPTION_LENGTH = 1000;

export type SplitTaskPromptInput = {
  projectName: string;
  stageName: string | null;
  task: { title: string; weight: number; description: string | null };
  /** Outras tarefas da mesma etapa (para não repetir). */
  siblings: string[];
};

/** O que foi enviado à IA (vai para `ai_suggestions.input_json`). */
export type SplitTaskContext = SplitTaskPromptInput;

/** Texto escrito pela pessoa, entre as marcas. */
export function delimited(text: string): string {
  return `<<<\n${text}\n>>>`;
}

/**
 * Prompt da `split-task` (IA9): quebrar uma tarefa grande em tarefas menores,
 * que juntas a completam. Título, descrição e nomes vão delimitados. Função pura.
 */
export function buildSplitTaskPrompt(input: SplitTaskPromptInput): {
  system: string;
  prompt: string;
  context: SplitTaskContext;
} {
  const description = input.task.description?.trim()
    ? input.task.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
    : null;
  const context: SplitTaskContext = {
    projectName: input.projectName,
    stageName: input.stageName,
    task: {
      title: input.task.title,
      weight: input.task.weight,
      description,
    },
    siblings: [...input.siblings],
  };

  const siblings = context.siblings.length
    ? delimited(context.siblings.map((t) => `- ${t}`).join("\n"))
    : "(nenhuma outra tarefa)";

  const prompt = [
    `Divida a tarefa abaixo em tarefas menores. Ela ficou grande demais para uma sessão de trabalho.`,
    `Projeto (nome escrito pela pessoa):\n${delimited(context.projectName)}`,
    `Etapa: ${context.stageName ? `\n${delimited(context.stageName)}` : "(sem etapa)"}`,
    `Tarefa a dividir (peso ${context.task.weight}):\n${delimited(context.task.title)}`,
    `Descrição da tarefa:\n${description ? delimited(description) : "(sem descrição)"}`,
    `Outras tarefas da mesma etapa (não repita estas):\n${siblings}`,
    `O que devolver:
- tasks: de 2 a 6 tarefas menores que, juntas, completam a tarefa original, na ordem em que devem ser feitas.
- Cada tarefa começa com um verbo e cabe em uma sessão de trabalho, com weight 1, 2 ou 3.
- Não inclua a tarefa original nem tarefas que já existem na etapa.`,
  ].join("\n\n");

  return { system: SYSTEM_PROMPT, prompt, context };
}

/** Corta a lista em `MAX_SUGGESTED_TASKS` (modelos menores às vezes exageram). */
export function sanitizeTaskListResult(result: TaskListResult): TaskListResult {
  return { tasks: result.tasks.slice(0, MAX_SUGGESTED_TASKS) };
}
