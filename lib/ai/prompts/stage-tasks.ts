import { delimited } from "./split-task";
import { SYSTEM_PROMPT } from "./system";

/** Tarefas por etapa mostradas à IA: o contexto fica pequeno. */
export const MAX_CONTEXT_TASKS_PER_STAGE = 15;

export type StageTasksPromptInput = {
  projectName: string;
  /** Etapas do projeto, na ordem, com as tarefas finitas de cada uma. */
  stages: { name: string; tasks: { title: string; done: boolean }[] }[];
  /** Índice da etapa alvo em `stages`. */
  targetIndex: number;
};

/** O que foi enviado à IA (vai para `ai_suggestions.input_json`). */
export type StageTasksContext = {
  projectName: string;
  stages: { name: string; tasks: { title: string; done: boolean }[] }[];
  targetStage: string;
};

/**
 * Prompt da `stage-tasks` (IA9): sugerir tarefas para uma etapa (vazia ou a
 * próxima), olhando o projeto inteiro. Os nomes vêm da pessoa, por isso o
 * bloco do projeto vai delimitado. Função pura.
 */
export function buildStageTasksPrompt(input: StageTasksPromptInput): {
  system: string;
  prompt: string;
  context: StageTasksContext;
} {
  const target = input.stages[input.targetIndex];
  if (!target) throw new Error("Etapa alvo fora da lista");
  const context: StageTasksContext = {
    projectName: input.projectName,
    stages: input.stages.map((s) => ({
      name: s.name,
      tasks: s.tasks.slice(0, MAX_CONTEXT_TASKS_PER_STAGE),
    })),
    targetStage: target.name,
  };

  const outline = context.stages
    .map((stage, i) => {
      const marker = i === input.targetIndex ? " ← etapa alvo" : "";
      const tasks = stage.tasks.length
        ? stage.tasks
            .map((t) => `    - ${t.title}${t.done ? " (concluída)" : ""}`)
            .join("\n")
        : "    (sem tarefas)";
      return `  ${i + 1}. ${stage.name}${marker}\n${tasks}`;
    })
    .join("\n");

  const prompt = [
    `Sugira tarefas para uma etapa de um projeto que já está em andamento.`,
    `Projeto e etapas, na ordem (nomes escritos pela pessoa, entre as marcas):\n${delimited(
      `Projeto: ${context.projectName}\n${outline}`,
    )}`,
    `Etapa alvo: “${context.targetStage}” (etapa ${input.targetIndex + 1}).`,
    `O que devolver:
- tasks: de 2 a 6 tarefas novas para a etapa alvo, na ordem em que devem ser feitas, coerentes com o que já foi feito nas outras etapas.
- Não repita tarefas que já existem no projeto.
- Cada tarefa começa com um verbo e cabe em uma sessão de trabalho, com weight 1, 2 ou 3.`,
  ].join("\n\n");

  return { system: SYSTEM_PROMPT, prompt, context };
}
