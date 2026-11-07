import type { PreviousBreakdown } from "./prompts/regenerate";
import type {
  BreakdownResult,
  ClassifyResult,
  TaskListResult,
} from "./schemas";

/** Mensagem mostrada quando a chamada nem chega ao servidor (sem internet). */
export const AI_NETWORK_MESSAGE =
  "Sem conexão com a internet. O item continua na caixa de entrada.";

const GENERIC_MESSAGE = "Não foi possível falar com a IA agora. Tente de novo.";

/** Erro de uma rota de IA, já com a mensagem em pt-BR para a tela. */
export class AiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = "AiRequestError";
  }
}

export type ClassifyResponse = { suggestionId: string; result: ClassifyResult };
export type BreakdownResponse = {
  suggestionId: string;
  result: BreakdownResult;
};

export type BreakdownRequest = {
  inboxItemId: string;
  answers: Record<string, string>;
  categoryId?: string;
  templateId?: string;
  /** "Pedir outra versão": a estrutura atual da revisão (rota `regenerate`). */
  previous?: PreviousBreakdown;
};

export type TaskListResponse = {
  suggestionId: string;
  result: TaskListResult;
};

/** POST JSON para `/api/ai/<rota>` (navegador); erros viram `AiRequestError`. */
async function postAi<T>(route: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/ai/${route}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AiRequestError(AI_NETWORK_MESSAGE, null);
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error
        : GENERIC_MESSAGE;
    throw new AiRequestError(message, response.status);
  }
  return data as T;
}

export function requestClassify(
  inboxItemId: string,
): Promise<ClassifyResponse> {
  return postAi("classify", { inboxItemId });
}

export function requestBreakdown(
  body: BreakdownRequest,
): Promise<BreakdownResponse> {
  return postAi("breakdown", body);
}

/** Sugestão de nota de retomada para o projeto (só sugere; quem grava é a pessoa). */
export function requestResumeNote(
  projectId: string,
): Promise<{ text: string }> {
  return postAi("resume-note", { projectId });
}

/** Partes menores de uma tarefa grande (IA9; só sugere). */
export function requestSplitTask(taskId: string): Promise<TaskListResponse> {
  return postAi("split-task", { taskId });
}

/** Tarefas sugeridas para uma etapa do projeto (IA9; só sugere). */
export function requestStageTasks(
  projectId: string,
  stageId: string,
): Promise<TaskListResponse> {
  return postAi("stage-tasks", { projectId, stageId });
}

/** Mensagem para a tela a partir de qualquer erro das rotas de IA. */
export function aiErrorMessage(error: unknown): string {
  return error instanceof AiRequestError ? error.message : GENERIC_MESSAGE;
}
