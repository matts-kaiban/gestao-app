import type { ProjectStatus } from "./mappers";

/**
 * Chaves do TanStack Query. Tudo de projetos começa com ["projects"], então
 * invalidar `queryKeys.projects.all` atualiza a lista e as centrais abertas.
 */
export const queryKeys = {
  projects: {
    all: ["projects"] as const,
    list: (status?: ProjectStatus[]) =>
      ["projects", "list", status ? [...status].sort() : "default"] as const,
    bundle: (id: string) => ["projects", "bundle", id] as const,
  },
  tasks: {
    all: ["tasks"] as const,
    /** Quadros do kanban; `projectId` ausente = kanban geral. */
    boards: ["tasks", "board"] as const,
    board: (projectId?: string) =>
      ["tasks", "board", projectId ?? "all"] as const,
    /** Painel de detalhe (campos, descrição e ids das etiquetas). */
    detail: (id: string) => ["tasks", "detail", id] as const,
    attachments: (id: string) => ["tasks", "attachments", id] as const,
  },
  tags: {
    all: ["tags"] as const,
  },
  categories: {
    all: ["categories"] as const,
  },
  inbox: {
    all: ["inbox"] as const,
    /** Itens novos da caixa de entrada. */
    new: ["inbox", "new"] as const,
  },
  ai: {
    /** Classificação de um item da caixa (uma chamada por item aberto). */
    classify: (inboxItemId: string) => ["ai", "classify", inboxItemId] as const,
  },
};

/**
 * Escopo de mutação do TanStack Query: as alterações da mesma tarefa no
 * detalhe rodam uma de cada vez, na ordem em que foram pedidas.
 */
export function taskDetailScope(taskId: string): { id: string } {
  return { id: `task-detail-${taskId}` };
}
