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
  },
  categories: {
    all: ["categories"] as const,
  },
};
