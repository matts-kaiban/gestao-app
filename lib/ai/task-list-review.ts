import type { Weight } from "@/lib/domain/types";
import type { TaskListResult } from "./schemas";

/**
 * Uma tarefa sugerida na revisão de "Dividir com IA" e "Sugerir tarefas com
 * IA" (IA9). Tudo fica no navegador até a confirmação (IA10).
 */
export type TaskListItem = {
  id: string;
  title: string;
  weight: Weight;
  /** Desmarcada = não é criada. */
  checked: boolean;
};

/** Estado inicial a partir da saída da IA: tudo marcado. */
export function taskListReviewFrom(
  result: TaskListResult,
  newId: () => string = () => crypto.randomUUID(),
): TaskListItem[] {
  return result.tasks.map((task) => ({
    id: newId(),
    title: task.title,
    weight: task.weight,
    checked: true,
  }));
}

/** O que será criado: só as marcadas e com texto, sem espaços nas pontas. */
export function checkedTaskList(
  items: TaskListItem[],
): { title: string; weight: Weight }[] {
  return items
    .filter((item) => item.checked && item.title.trim() !== "")
    .map((item) => ({ title: item.title.trim(), weight: item.weight }));
}
