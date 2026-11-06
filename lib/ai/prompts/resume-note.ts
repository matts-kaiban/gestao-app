import { SYSTEM_PROMPT } from "./system";

/** Eventos do projeto enviados à IA: os mais recentes, para o contexto ficar pequeno. */
export const MAX_RESUME_EVENTS = 50;

/** Linha de `task_events` como o prompt precisa dela. */
export type ResumeEventRow = {
  type: string;
  task_id: string;
  from_json: unknown;
  to_json: unknown;
  at: string;
};

export type ResumeNotePromptInput = {
  projectName: string;
  /** Frases já prontas (ver `toResumeEvents`), da mais antiga para a mais nova. */
  events: string[];
  nextTaskTitle: string | null;
  previousNote: string | null;
};

/** O que foi enviado à IA (vai para `ai_suggestions.input_json`). */
export type ResumeNoteContext = {
  projectName: string;
  events: string[];
  nextTaskTitle: string | null;
  previousNote: string | null;
};

function field(json: unknown, key: string): string | null {
  if (typeof json !== "object" || json === null) return null;
  const value = (json as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

const STATUS_VERBS: Record<string, string> = {
  done: "Concluiu",
  doing: "Começou",
  todo: "Reabriu",
};

/**
 * Transforma `task_events` (do mais antigo ao mais novo) em frases curtas.
 * Reordenações dentro da etapa não contam; mudar de etapa, sim. `titles` dá o
 * nome atual das tarefas que ainda existem (os eventos de status não guardam o título).
 */
export function toResumeEvents(
  rows: ResumeEventRow[],
  titles: Map<string, string>,
): string[] {
  const lines: string[] = [];
  for (const row of rows) {
    const name =
      field(row.to_json, "title") ??
      field(row.from_json, "title") ??
      titles.get(row.task_id) ??
      "(tarefa)";
    switch (row.type) {
      case "created":
        lines.push(`Criou a tarefa “${name}”`);
        break;
      case "deleted":
        lines.push(`Apagou a tarefa “${name}”`);
        break;
      case "renamed":
        lines.push(
          `Renomeou a tarefa “${field(row.from_json, "title") ?? name}” para “${field(row.to_json, "title") ?? name}”`,
        );
        break;
      case "status_changed": {
        const verb = STATUS_VERBS[field(row.to_json, "status") ?? ""];
        if (verb) lines.push(`${verb} a tarefa “${titles.get(row.task_id) ?? name}”`);
        break;
      }
      case "weight_changed":
        lines.push(`Mudou o peso da tarefa “${titles.get(row.task_id) ?? name}”`);
        break;
      case "moved":
        if (
          typeof row.to_json === "object" &&
          row.to_json !== null &&
          "stage_id" in row.to_json
        )
          lines.push(`Mudou a tarefa “${titles.get(row.task_id) ?? name}” de etapa`);
        break;
    }
  }
  return lines;
}

/**
 * Prompt da nota de retomada (P6): o que mudou no projeto desde a última nota,
 * a próxima tarefa e a nota anterior. Só dados do próprio projeto. A nota
 * anterior é texto da pessoa, por isso vai delimitada. Função pura.
 */
export function buildResumeNotePrompt(input: ResumeNotePromptInput): {
  system: string;
  prompt: string;
  context: ResumeNoteContext;
} {
  const context: ResumeNoteContext = {
    projectName: input.projectName,
    events: input.events.slice(-MAX_RESUME_EVENTS),
    nextTaskTitle: input.nextTaskTitle,
    previousNote: input.previousNote,
  };

  const eventLines = context.events.length
    ? context.events.map((e) => `- ${e}`).join("\n")
    : "(nenhuma mudança registrada)";

  const prompt = `Escreva a nota de retomada do projeto “${context.projectName}”: o que a pessoa fez desde a última nota e onde parou, para ela retomar depois sem perder o fio.

Mudanças nas tarefas desde a última nota (da mais antiga para a mais nova):
${eventLines}

Próxima tarefa do projeto: ${context.nextTaskTitle ? `“${context.nextTaskTitle}”` : "(nenhuma tarefa aberta)"}

Nota anterior (texto escrito pela pessoa, entre as marcas):
<<<
${context.previousNote ?? "(nenhuma nota anterior)"}
>>>

O que devolver:
- text: a nota, em primeira pessoa, com 1 ou 2 frases curtas. Diga o que foi feito e termine com o próximo passo. Use só o que está acima; não invente trabalho que não aparece nas mudanças.`;

  return { system: SYSTEM_PROMPT, prompt, context };
}
