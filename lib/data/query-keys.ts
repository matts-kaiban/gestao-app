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
    workspace: (weekStart: string) =>
      ["projects", "workspace", weekStart] as const,
  },
  tasks: {
    all: ["tasks"] as const,
    /** Quadros do kanban; `projectId` ausente = kanban geral. */
    boards: ["tasks", "board"] as const,
    board: (projectId?: string) =>
      ["tasks", "board", projectId ?? "all"] as const,
    /** Dados do Hoje no dia `date` (tarefas, conclusões, projetos, próximas tarefas). */
    today: (date: string) => ["tasks", "today", date] as const,
    /** Tarefas concluídas no dia `date`. */
    completedToday: (date: string) =>
      ["tasks", "completed-today", date] as const,
    /** Rotinas recorrentes avulsas. */
    routines: ["tasks", "routines"] as const,
    /** "Todas as tarefas": abertas, sem data ou de `date` em diante. */
    open: (date: string) => ["tasks", "open", date] as const,
    /** Painel de detalhe (campos, descrição e ids das etiquetas). */
    detail: (id: string) => ["tasks", "detail", id] as const,
    attachments: (id: string) => ["tasks", "attachments", id] as const,
  },
  settings: {
    all: ["settings"] as const,
    preferences: ["settings", "preferences"] as const,
  },
  tags: {
    all: ["tags"] as const,
  },
  categories: {
    all: ["categories"] as const,
  },
  templates: {
    all: ["templates"] as const,
  },
  auth: {
    /** Usuário logado (e-mail mostrado em Configurações). */
    user: ["auth", "user"] as const,
  },
  usage: {
    /** Uso dos limites gratuitos (Configurações). */
    ai: ["usage", "ai"] as const,
    storage: ["usage", "storage"] as const,
  },
  search: {
    /** Resultados da busca global para o texto `q` (já aparado). */
    results: (q: string) => ["search", q] as const,
  },
  inbox: {
    all: ["inbox"] as const,
    /** Itens novos da caixa de entrada. */
    new: ["inbox", "new"] as const,
  },
  sessions: {
    all: ["sessions"] as const,
    /** A sessão de trabalho aberta (de qualquer projeto). */
    open: ["sessions", "open"] as const,
    /** Última sessão encerrada do projeto sem nota de retomada. */
    withoutNote: (projectId: string) =>
      ["sessions", "without-note", projectId] as const,
    /** Diário de notas do projeto, com o limite da página. */
    notes: (projectId: string, limit: number) =>
      ["sessions", "notes", projectId, limit] as const,
  },
  ai: {
    /** Classificação de um item da caixa (uma chamada por item aberto). */
    classify: (inboxItemId: string) => ["ai", "classify", inboxItemId] as const,
    /** Nota sugerida do projeto desde a última nota (`null` = ainda sem nota). */
    resumeNote: (projectId: string, lastNoteId: string | null) =>
      ["ai", "resume-note", projectId, lastNoteId ?? "none"] as const,
    /** Partes sugeridas para uma tarefa ("Dividir com IA"). */
    splitTask: (taskId: string) => ["ai", "split-task", taskId] as const,
    /** Tarefas sugeridas para uma etapa ("Sugerir tarefas com IA"). */
    stageTasks: (stageId: string, round: number) =>
      ["ai", "stage-tasks", stageId, round] as const,
  },
};

/**
 * Escopo de mutação do TanStack Query: as alterações da mesma tarefa no
 * detalhe rodam uma de cada vez, na ordem em que foram pedidas.
 */
export function taskDetailScope(taskId: string): { id: string } {
  return { id: `task-detail-${taskId}` };
}
