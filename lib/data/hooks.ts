"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  requestBreakdown,
  requestClassify,
  requestResumeNote,
  requestSplitTask,
  requestStageTasks,
} from "@/lib/ai/client";
import { createBrowserSupabase } from "@/lib/supabase/client";
import type { DomainTask, Recurrence } from "@/lib/domain/types";
import { finalizeSuggestion } from "./ai-suggestions";
import {
  addLinkAttachment,
  getAttachmentUrl,
  listAttachments,
  removeAttachment,
  uploadAttachment,
  type AttachmentRow,
} from "./attachments";
import { listBoardTasks } from "./board";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
  type CategoryInput,
} from "./categories";
import { searchAll } from "./search";
import { aiUsageThisMonth, storageUsedBytes } from "./usage";
import {
  discardInboxItem,
  listInbox,
  markProcessed,
  restoreInboxItem,
  type InboxRow,
} from "./inbox";
import type { ProjectStatus, Sb } from "./mappers";
import {
  createProject,
  createProjectFromStructure,
  createProjectLink,
  deleteProject,
  deleteProjectLink,
  getProjectBundle,
  listProjects,
  updateProject,
  type ProjectInput,
  type ProjectLinkInput,
  type ProjectPatch,
  type StructureInput,
} from "./projects";
import { queryKeys, taskDetailScope } from "./query-keys";
import {
  createResumeNote,
  deleteResumeNote,
  endSession,
  expireStaleSessions,
  findSessionWithoutNote,
  getOpenSession,
  listResumeNotes,
  startSession,
  updateResumeNote,
} from "./sessions";
import {
  createStage,
  deleteStage,
  reorderStages,
  updateStage,
  type StageInput,
  type StagePatch,
} from "./stages";
import { listOpenTasks } from "./open-tasks";
import { listTags, setTaskTags, upsertTag, type TagInput } from "./tags";
import {
  completeTask,
  fetchTodayInput,
  hideProjectToday,
  listCompletedToday,
  listNextTasks,
  stampDate,
  undoCompleteTask,
  unhideProjectToday,
  type TodayInput,
} from "./today";
import {
  createRoutine,
  deleteRoutine,
  getPreferences,
  listRoutines,
  savePreferences,
  updateRoutineRecurrence,
  type AppPreferences,
} from "./settings";
import {
  getWorkspaceData,
  saveProjectOrder,
  sortProjectsByOrder,
  upsertWeeklyFocus,
  type WorkspaceData,
} from "./workspace";
import {
  addTasksToStage,
  createTask,
  deleteTask,
  getTaskDetail,
  moveTaskToStage,
  reorderTasks,
  splitTask,
  updateTask,
  type TaskDetail,
  type TaskDraft,
  type TaskInput,
  type TaskPatch,
} from "./tasks";
import {
  applyTemplate,
  listTemplates,
  saveAsTemplate,
  type ApplyTemplateOverrides,
} from "./templates";

// O cliente é criado só quando a consulta roda (no navegador), nunca na
// pré-renderização. createBrowserClient já reaproveita uma instância única.
const browserSupabase = (): Sb => createBrowserSupabase();

export function useProjects(opts: { status?: ProjectStatus[]; enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.projects.list(opts.status),
    queryFn: () => listProjects(browserSupabase(), opts),
    enabled: opts.enabled,
    refetchOnWindowFocus: true,
  });
}

export function useProjectBundle(id: string) {
  return useQuery({
    queryKey: queryKeys.projects.bundle(id),
    queryFn: () => getProjectBundle(browserSupabase(), id),
    enabled: Boolean(id),
    refetchOnWindowFocus: true,
  });
}

/** Tarefas do kanban: as de um projeto, ou as dos projetos ativos (sem `projectId`). */
export function useBoardTasks(projectId?: string, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.tasks.board(projectId),
    queryFn: () => listBoardTasks(browserSupabase(), { projectId }),
    enabled: opts.enabled,
    refetchOnWindowFocus: true,
  });
}

/** O que a tela Hoje precisa no dia `today` (recarrega ao mudar o dia). */
export type TodayData = {
  input: TodayInput;
  /** A próxima tarefa de cada projeto ativo, por id do projeto. */
  nextTasks: Record<string, DomainTask>;
};

export function useTodayData(today: string) {
  return useQuery({
    queryKey: queryKeys.tasks.today(today),
    queryFn: async (): Promise<TodayData> => {
      const sb = browserSupabase();
      const [input, nextTasks] = await Promise.all([
        fetchTodayInput(sb, today),
        listNextTasks(sb),
      ]);
      return { input, nextTasks };
    },
    refetchOnWindowFocus: true,
  });
}

/** "Todas as tarefas": abertas, não recorrentes, sem data ou de `today` em diante. */
export function useOpenTasks(today: string) {
  return useQuery({
    queryKey: queryKeys.tasks.open(today),
    queryFn: () => listOpenTasks(browserSupabase(), today),
    refetchOnWindowFocus: true,
  });
}

export type TodayActionInput =
  | { type: "complete" | "undo-complete"; task: DomainTask }
  | { type: "hide" | "unhide"; projectId: string };

/** A ação com o dia (Brasília) em que foi feita: gravar e desfazer usam sempre esse dia. */
export type TodayAction = TodayActionInput & { date: string };

/** O Hoje já sem o item que a ação tira da tela (mostrado enquanto salva). */
function applyTodayAction(data: TodayData, action: TodayAction): TodayData {
  const { input } = data;
  if (action.type === "complete") {
    const { task } = action;
    return {
      ...data,
      input:
        task.recurrence === null
          ? { ...input, tasks: input.tasks.filter((t) => t.id !== task.id) }
          : {
              ...input,
              completions: [...input.completions, { taskId: task.id, date: action.date }],
            },
    };
  }
  if (action.type === "hide") {
    return {
      ...data,
      input: {
        ...input,
        hiddenProjectIds: [...input.hiddenProjectIds, action.projectId],
      },
    };
  }
  return data;
}

/**
 * Concluir (comum ou recorrente) e "Hoje não", com "Desfazer". A linha some na
 * hora e volta se o salvamento falhar.
 */
export function useTodayMutation() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (action: TodayAction) => {
      const sb = browserSupabase();
      switch (action.type) {
        case "complete":
          return completeTask(sb, action.task, action.date);
        case "undo-complete":
          return undoCompleteTask(sb, action.task, action.date);
        case "hide":
          return hideProjectToday(sb, action.projectId, action.date);
        case "unhide":
          return unhideProjectToday(sb, action.projectId, action.date);
      }
    },
    onMutate: async (action) => {
      const key = queryKeys.tasks.today(action.date);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<TodayData>(key);
      if (previous)
        queryClient.setQueryData<TodayData>(
          key,
          applyTodayAction(previous, action),
        );
      return { previous };
    },
    // Avisos no nível do hook: valem mesmo que a linha já tenha saído da tela.
    onSuccess: (_data, action) => {
      if (action.type === "complete")
        toast("Tarefa concluída", {
          action: {
            label: "Desfazer",
            onClick: () =>
              mutation.mutate({ type: "undo-complete", task: action.task, date: action.date }),
          },
        });
      else if (action.type === "hide")
        toast("Projeto fora do Hoje até amanhã", {
          action: {
            label: "Desfazer",
            onClick: () =>
              mutation.mutate({ type: "unhide", projectId: action.projectId, date: action.date }),
          },
        });
    },
    onError: (_error, action, context) => {
      if (context?.previous)
        queryClient.setQueryData(queryKeys.tasks.today(action.date), context.previous);
      toast.error(
        action.type === "complete" || action.type === "undo-complete"
          ? "Não foi possível salvar a conclusão."
          : "Não foi possível esconder o projeto.",
      );
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
      ]),
  });
  return {
    /** Carimba o dia de Brasília do momento da ação (não o do último render). */
    mutate: (action: TodayActionInput) =>
      mutation.mutate(stampDate(action) as TodayAction),
  };
}

export function useCategories(opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.categories.all,
    queryFn: () => listCategories(browserSupabase()),
    enabled: opts.enabled,
  });
}

export type CategoryAction =
  | { type: "create"; input: CategoryInput }
  | { type: "update"; id: string; patch: Partial<CategoryInput> }
  | { type: "delete"; id: string };

/** Cria, altera ou apaga categorias (apagar deixa os projetos sem categoria). */
export function useCategoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: CategoryAction) => {
      const sb = browserSupabase();
      switch (action.type) {
        case "create":
          await createCategory(sb, action.input);
          return;
        case "update":
          await updateCategory(sb, action.id, action.patch);
          return;
        case "delete":
          await deleteCategory(sb, action.id);
          return;
      }
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.categories.all }),
        // Projetos e modelos mostram a categoria; apagar zera a deles.
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.templates.all }),
      ]),
  });
}

/** Chamadas de IA do mês (Brasília) por provedor. */
export function useAiUsage() {
  return useQuery({
    queryKey: queryKeys.usage.ai,
    queryFn: () => aiUsageThisMonth(browserSupabase()),
    refetchOnWindowFocus: true,
  });
}

/** Bytes usados pelos anexos no Storage. */
export function useStorageUsed() {
  return useQuery({
    queryKey: queryKeys.usage.storage,
    queryFn: () => storageUsedBytes(browserSupabase()),
    refetchOnWindowFocus: true,
  });
}

/** Resultados da busca global; `q` já aparado (menos de 2 letras = sem consulta). */
export function useSearch(q: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.search.results(q),
    queryFn: () => searchAll(browserSupabase(), q),
    enabled,
    staleTime: 10_000,
    retry: false,
  });
}

/** Itens novos da caixa de entrada, do mais recente ao mais antigo. */
export function useInbox() {
  return useQuery({
    queryKey: queryKeys.inbox.new,
    queryFn: () => listInbox(browserSupabase(), "new"),
    refetchOnWindowFocus: true,
  });
}

/**
 * Descarta ou restaura (desfazer) um item da caixa. O descarte some da lista na
 * hora e volta se o salvamento falhar.
 */
export function useInboxMutation() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (action: { type: "discard" | "restore"; id: string }) => {
      const sb = browserSupabase();
      if (action.type === "discard") await discardInboxItem(sb, action.id);
      else await restoreInboxItem(sb, action.id);
    },
    onMutate: async (action) => {
      if (action.type !== "discard") return {};
      await queryClient.cancelQueries({ queryKey: queryKeys.inbox.new });
      const previous = queryClient.getQueryData<InboxRow[]>(
        queryKeys.inbox.new,
      );
      queryClient.setQueryData<InboxRow[]>(
        queryKeys.inbox.new,
        previous?.filter((row) => row.id !== action.id),
      );
      return { previous };
    },
    // Avisos no nível do hook: continuam valendo mesmo se a lista re-renderizar
    // ou sair da tela antes de o salvamento terminar.
    onSuccess: (_data, action) => {
      if (action.type !== "discard") return;
      toast("Ideia descartada", {
        action: {
          label: "Desfazer",
          onClick: () => mutation.mutate({ type: "restore", id: action.id }),
        },
      });
    },
    onError: (_error, action, context) => {
      if (context?.previous)
        queryClient.setQueryData(queryKeys.inbox.new, context.previous);
      toast.error(
        action.type === "discard"
          ? "Não foi possível descartar a ideia."
          : "Não foi possível desfazer o descarte.",
      );
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox.all }),
  });
  return mutation;
}

export type TaskAction =
  | { type: "create"; input: TaskInput }
  | { type: "update"; id: string; patch: TaskPatch }
  | { type: "delete"; id: string }
  | { type: "reorder"; stageId: string; orderedIds: string[] }
  | { type: "move"; id: string; stageId: string; orderedIds: string[] };

export async function runTaskAction(
  sb: Sb,
  action: TaskAction,
): Promise<DomainTask | null> {
  switch (action.type) {
    case "create":
      return createTask(sb, action.input);
    case "update":
      return updateTask(sb, action.id, action.patch);
    case "delete":
      await deleteTask(sb, action.id);
      return null;
    case "reorder":
      await reorderTasks(sb, action.stageId, action.orderedIds);
      return null;
    case "move":
      await moveTaskToStage(sb, action.id, action.stageId, action.orderedIds);
      return null;
  }
}

/** Cria, altera, apaga, reordena ou move tarefas e atualiza projetos e listas de tarefas. */
export function useTaskMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: TaskAction) =>
      runTaskAction(browserSupabase(), action),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
      ]),
  });
}

/** Tarefa aberta no painel de detalhe. */
export function useTaskDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.tasks.detail(id),
    queryFn: () => getTaskDetail(browserSupabase(), id),
  });
}

/** O valor que o detalhe mostra enquanto o patch é salvo. */
function applyTaskPatch(detail: TaskDetail, patch: TaskPatch): TaskDetail {
  const next = { ...detail };
  if (patch.title !== undefined) next.title = patch.title;
  if (patch.weight !== undefined) next.weight = patch.weight;
  if (patch.status !== undefined) {
    next.status = patch.status;
    next.completedAt =
      patch.status === "done" ? new Date().toISOString() : null;
  }
  if (patch.dueDate !== undefined) next.dueDate = patch.dueDate;
  if (patch.recurrence !== undefined) next.recurrence = patch.recurrence;
  if (patch.waitingOn !== undefined) next.waitingOn = patch.waitingOn;
  if (patch.descriptionJson !== undefined)
    next.descriptionJson = patch.descriptionJson;
  if (patch.descriptionText !== undefined)
    next.descriptionText = patch.descriptionText;
  if (patch.projectId !== undefined) {
    next.projectId = patch.projectId;
    next.stageId = patch.stageId ?? null;
  } else if (patch.stageId !== undefined) {
    next.stageId = patch.stageId;
  }
  return next;
}

/**
 * Altera campos da tarefa aberta no detalhe: mostra o valor novo na hora,
 * volta ao anterior se falhar e depois atualiza projetos e listas de tarefas.
 */
export function useTaskDetailMutation(id: string) {
  const queryClient = useQueryClient();
  const key = queryKeys.tasks.detail(id);
  return useMutation({
    // Em fila: um salvamento mais antigo (ex.: descrição do debounce) nunca
    // chega depois de um mais novo. O valor otimista continua imediato.
    scope: taskDetailScope(id),
    mutationFn: (patch: TaskPatch) => updateTask(browserSupabase(), id, patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<TaskDetail>(key);
      if (previous)
        queryClient.setQueryData<TaskDetail>(
          key,
          applyTaskPatch(previous, patch),
        );
      return { previous };
    },
    onError: (_error, _patch, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
      ]),
  });
}

export function useTags() {
  return useQuery({
    queryKey: queryKeys.tags.all,
    queryFn: () => listTags(browserSupabase()),
  });
}

/** Cria ou altera uma etiqueta e devolve a etiqueta gravada. */
export function useUpsertTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TagInput) => upsertTag(browserSupabase(), input),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.tags.all }),
        // Cards do kanban mostram nome e cor das etiquetas.
        queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
      ]),
  });
}

/** Troca as etiquetas da tarefa (otimista no detalhe). */
export function useSetTaskTags(taskId: string) {
  const queryClient = useQueryClient();
  const key = queryKeys.tasks.detail(taskId);
  return useMutation({
    mutationFn: (tagIds: string[]) =>
      setTaskTags(browserSupabase(), taskId, tagIds),
    onMutate: async (tagIds) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<TaskDetail>(key);
      if (previous)
        queryClient.setQueryData<TaskDetail>(key, { ...previous, tagIds });
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
  });
}

export function useAttachments(taskId: string) {
  return useQuery({
    queryKey: queryKeys.tasks.attachments(taskId),
    queryFn: () => listAttachments(browserSupabase(), taskId),
  });
}

export type AttachmentAction =
  | { type: "upload"; file: File }
  | { type: "link"; name?: string; url: string }
  | { type: "remove"; row: AttachmentRow };

/** Envia arquivo, adiciona link ou remove anexo da tarefa. */
export function useAttachmentMutation(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: AttachmentAction) => {
      const sb = browserSupabase();
      switch (action.type) {
        case "upload":
          await uploadAttachment(sb, taskId, action.file);
          return;
        case "link":
          await addLinkAttachment(sb, taskId, action);
          return;
        case "remove":
          await removeAttachment(sb, action.row);
          return;
      }
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.tasks.attachments(taskId),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.usage.storage }),
      ]),
  });
}

/** Endereço para abrir um anexo (URL assinada de 60 s para arquivos). */
export function attachmentUrl(row: AttachmentRow): Promise<string> {
  return getAttachmentUrl(browserSupabase(), row);
}

export type StageAction =
  | { type: "create"; input: StageInput }
  | { type: "update"; id: string; patch: StagePatch }
  | { type: "delete"; id: string }
  | { type: "reorder"; projectId: string; orderedIds: string[] };

async function runStageAction(sb: Sb, action: StageAction): Promise<void> {
  switch (action.type) {
    case "create":
      await createStage(sb, action.input);
      return;
    case "update":
      await updateStage(sb, action.id, action.patch);
      return;
    case "delete":
      await deleteStage(sb, action.id);
      return;
    case "reorder":
      await reorderStages(sb, action.projectId, action.orderedIds);
      return;
  }
}

/** Cria, renomeia, apaga ou reordena etapas (apagar leva as tarefas junto). */
export function useStageMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: StageAction) =>
      runStageAction(browserSupabase(), action),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
      ]),
  });
}

/** Cria um projeto e devolve o id dele. */
export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ProjectInput) =>
      createProject(browserSupabase(), input),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
  });
}

/** Altera nome, categoria, prazo, status ou `ai_disabled` de um projeto. */
export function useUpdateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ProjectPatch }) =>
      updateProject(browserSupabase(), id, patch),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
  });
}

/** Apaga um projeto e todas as suas etapas, tarefas e anexos. */
export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteProject(browserSupabase(), id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.projects.all });
      const previous = queryClient.getQueriesData<WorkspaceData>({
        queryKey: ["projects", "workspace"],
      });
      queryClient.setQueriesData<WorkspaceData>(
        { queryKey: ["projects", "workspace"] },
        (old) =>
          old
            ? {
                ...old,
                projects: old.projects.filter((p) => p.id !== id),
                stages: old.stages.filter((s) => s.project_id !== id),
                tasks: old.tasks.filter((t) => t.projectId !== id),
                weeklyFocus:
                  old.weeklyFocus?.projectId === id ? null : old.weeklyFocus,
              }
            : old,
      );
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        for (const [key, data] of context.previous) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
      ]),
  });
}

/** Reordena os projetos ativos no Workspace (lista lateral e Roadmap em sincronia). */
export function useReorderProjects(weekStart: string) {
  const queryClient = useQueryClient();
  const key = queryKeys.projects.workspace(weekStart);

  const previewOrder = (orderedIds: string[]) => {
    queryClient.setQueryData<WorkspaceData>(key, (old) =>
      old
        ? {
            ...old,
            projects: sortProjectsByOrder(old.projects, orderedIds),
          }
        : old,
    );
  };

  const mutation = useMutation({
    mutationFn: (orderedIds: string[]) =>
      saveProjectOrder(browserSupabase(), orderedIds),
    onMutate: async (orderedIds) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<WorkspaceData>(key);
      if (previous) {
        queryClient.setQueryData<WorkspaceData>(key, {
          ...previous,
          projects: sortProjectsByOrder(previous.projects, orderedIds),
        });
      }
      return { previous };
    },
    onError: (_err, _orderedIds, context) => {
      if (context?.previous) {
        queryClient.setQueryData(key, context.previous);
      }
      toast.error("Não foi possível salvar a ordem dos projetos.");
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
  });

  return {
    ...mutation,
    previewOrder,
  };
}

export type ProjectLinkAction =
  { type: "create"; input: ProjectLinkInput } | { type: "delete"; id: string };

/**
 * Classificação de um item da caixa pela IA. Uma chamada por item (o cache
 * evita repetir no StrictMode e ao reabrir); `refetch` = "Tentar de novo".
 */
export function useClassify(inboxItemId: string) {
  return useQuery({
    queryKey: queryKeys.ai.classify(inboxItemId),
    queryFn: () => requestClassify(inboxItemId),
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/** Pede a quebra em etapas e tarefas (só sugere; nada é criado). */
export function useBreakdown() {
  return useMutation({ mutationFn: requestBreakdown });
}

export type InboxOutcome =
  | {
      type: "project";
      itemId: string;
      suggestionId: string;
      structure: StructureInput;
    }
  | {
      type: "task";
      itemId: string;
      suggestionId?: string | null;
      input: TaskInput;
    };

export type InboxOutcomeResult = {
  type: "project" | "task";
  id: string;
  /** Criado, mas o item não saiu da caixa (o aviso fica com a tela). */
  stillInInbox: boolean;
};

/**
 * Confirmação da revisão (IA10): cria o projeto (com a versão final gravada na
 * sugestão, para o aprendizado) ou a tarefa, e tira o item da caixa.
 */
export function useProcessInbox() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (outcome: InboxOutcome): Promise<InboxOutcomeResult> => {
      const sb = browserSupabase();
      let id: string;
      if (outcome.type === "project") {
        id = await createProjectFromStructure(
          sb,
          outcome.structure,
          "ai",
          outcome.suggestionId,
        );
        try {
          await finalizeSuggestion(
            sb,
            outcome.suggestionId,
            outcome.structure,
            id,
          );
        } catch (error) {
          // Só o aprendizado perde esta versão; o projeto já existe.
          console.warn("[ia] não foi possível gravar a versão final", error);
        }
      } else {
        id = (
          await createTask(sb, {
            ...outcome.input,
            origin: outcome.suggestionId ? "ai" : "user",
            aiSuggestionId: outcome.suggestionId ?? null,
          })
        ).id;
      }
      try {
        await markProcessed(sb, outcome.itemId, { type: outcome.type, id });
        return { type: outcome.type, id, stillInInbox: false };
      } catch {
        return { type: outcome.type, id, stillInInbox: true };
      }
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.inbox.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
      ]),
  });
}

/** A sessão de trabalho aberta (de qualquer projeto) ou null. */
export function useOpenSession() {
  return useQuery({
    queryKey: queryKeys.sessions.open,
    queryFn: () => getOpenSession(browserSupabase()),
    refetchOnWindowFocus: true,
  });
}

/** Abre a sessão do projeto; devolve também a sessão anterior que foi encerrada. */
export function useStartSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectId: string) =>
      startSession(browserSupabase(), projectId),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all }),
  });
}

/** Encerra a sessão (ou só grava a nota de uma já encerrada). */
export function useEndSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, note }: { sessionId: string; note?: string }) =>
      endSession(browserSupabase(), sessionId, note),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all }),
        // A central mostra a nota mais recente (`latestNote` do pacote do projeto).
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
      ]),
  });
}

/** Fecha as sessões paradas há 2 h; devolve quantas foram fechadas. */
export function useExpireStaleSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (await expireStaleSessions(browserSupabase(), new Date())).length,
    onSuccess: (closed) => {
      if (closed > 0)
        void queryClient.invalidateQueries({
          queryKey: queryKeys.sessions.all,
        });
    },
  });
}

/** Última sessão encerrada do projeto que ficou sem nota (null = nada a avisar). */
export function useSessionWithoutNote(projectId: string) {
  return useQuery({
    queryKey: queryKeys.sessions.withoutNote(projectId),
    queryFn: () => findSessionWithoutNote(browserSupabase(), projectId),
    refetchOnWindowFocus: true,
  });
}

/** Diário do projeto: notas da mais nova para a mais antiga, até `limit`. */
export function useResumeNotes(projectId: string, limit: number, enabled = true) {
  return useQuery({
    queryKey: queryKeys.sessions.notes(projectId, limit),
    queryFn: () => listResumeNotes(browserSupabase(), projectId, limit),
    enabled,
    // Ao pedir "ver mais", mantém a lista atual na tela até a nova chegar.
    placeholderData: (previous) => previous,
  });
}

export type ResumeNoteAction =
  | { type: "create"; projectId: string; text: string }
  | { type: "update"; id: string; text: string }
  | { type: "delete"; id: string };

/** Criar, editar ou apagar uma nota do diário do projeto. */
export function useResumeNoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: ResumeNoteAction) => {
      const sb = browserSupabase();
      if (action.type === "create")
        await createResumeNote(sb, action.projectId, action.text);
      else if (action.type === "update")
        await updateResumeNote(sb, action.id, action.text);
      else await deleteResumeNote(sb, action.id);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all }),
        // "Onde você parou" mostra a nota mais recente (`latestNote` do pacote).
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
      ]),
  });
}

/**
 * Nota de retomada sugerida pela IA (só sugere). Fica em cache por projeto e
 * "desde a última nota": reabrir o diálogo reaproveita a sugestão, sem nova
 * chamada. `refetch` pede outra.
 */
export function useResumeNoteSuggestion(
  projectId: string,
  lastNoteId: string | null,
  enabled: boolean,
) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.ai.resumeNote(projectId, lastNoteId);
  // Depois de um erro (ex.: cota esgotada) não pede de novo sozinho ao reabrir:
  // só o `refetch` explícito ("Sugerir com IA") tenta outra vez.
  const failedBefore = queryClient.getQueryState(queryKey)?.status === "error";
  return useQuery({
    queryKey,
    queryFn: () => requestResumeNote(projectId),
    enabled: enabled && !failedBefore,
    staleTime: Infinity,
    gcTime: 60 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/** Modelos salvos (IA8), do mais novo ao mais antigo. */
export function useTemplates() {
  return useQuery({
    queryKey: queryKeys.templates.all,
    queryFn: () => listTemplates(browserSupabase()),
  });
}

/** "Salvar como modelo": devolve o id do modelo. */
export function useSaveTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, name }: { projectId: string; name: string }) =>
      saveAsTemplate(browserSupabase(), projectId, name),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.templates.all }),
  });
}

/** "Usar modelo": cria o projeto (sem IA) e devolve o id dele. */
export function useApplyTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      templateId,
      overrides,
    }: {
      templateId: string;
      overrides: ApplyTemplateOverrides;
    }) => applyTemplate(browserSupabase(), templateId, overrides),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
  });
}

/**
 * Sugestão da IA para dividir a tarefa (só sugere). Fica em cache enquanto a
 * pessoa revisa; `refetch` = "Tentar de novo". Sai do cache ao confirmar.
 */
export function useSplitTaskSuggestion(taskId: string) {
  return useQuery({
    queryKey: queryKeys.ai.splitTask(taskId),
    queryFn: () => requestSplitTask(taskId),
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/**
 * Sugestão da IA de tarefas para a etapa (só sugere). `round` muda depois de
 * uma confirmação: a sugestão usada fica para trás e a próxima é nova.
 */
export function useStageTasksSuggestion(
  projectId: string,
  stageId: string,
  round: number,
) {
  return useQuery({
    queryKey: queryKeys.ai.stageTasks(stageId, round),
    queryFn: () => requestStageTasks(projectId, stageId),
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export type AiTaskListConfirm = {
  suggestionId: string;
  tasks: TaskDraft[];
};

/** Grava a versão aceita (aprendizado); se falhar, só o aprendizado perde. */
async function finalizeQuietly(
  sb: Sb,
  suggestionId: string,
  tasks: TaskDraft[],
): Promise<void> {
  try {
    await finalizeSuggestion(sb, suggestionId, { tasks });
  } catch (error) {
    console.warn("[ia] não foi possível gravar a versão final", error);
  }
}

/**
 * Confirma "Dividir com IA" (IA10): troca a tarefa pelas partes revisadas numa
 * transação. Se falhar, a tarefa original continua.
 */
export function useConfirmSplit(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ suggestionId, tasks }: AiTaskListConfirm) => {
      const sb = browserSupabase();
      const ids = await splitTask(sb, taskId, tasks, suggestionId);
      await finalizeQuietly(sb, suggestionId, tasks);
      return ids;
    },
    // A sugestão em cache não é removida aqui: o diálogo ainda a observa e a
    // removeria → refetch → outra chamada à IA. A tarefa sumiu; o gcTime limpa.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
      ]),
  });
}

/**
 * Confirma "Sugerir tarefas com IA" (IA10): cria as revisadas no fim da etapa.
 * Para a próxima abertura pedir outra sugestão, quem chama troca a `round`.
 */
export function useAddStageTasks(stageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ suggestionId, tasks }: AiTaskListConfirm) => {
      const sb = browserSupabase();
      const ids = await addTasksToStage(sb, stageId, tasks, suggestionId);
      await finalizeQuietly(sb, suggestionId, tasks);
      return ids;
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
      ]),
  });
}

/** Adiciona ou remove links de apoio do projeto. */
export function useProjectLinkMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: ProjectLinkAction) => {
      const sb = browserSupabase();
      if (action.type === "create") await createProjectLink(sb, action.input);
      else await deleteProjectLink(sb, action.id);
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
  });
}

/** Dados consolidados do Workspace (projetos ativos, etapas, tarefas e foco da semana). */
export function useWorkspaceData(weekStart: string) {
  return useQuery<WorkspaceData>({
    queryKey: queryKeys.projects.workspace(weekStart),
    queryFn: () => getWorkspaceData(browserSupabase(), weekStart),
    refetchOnWindowFocus: true,
  });
}

/** Salva ou troca o foco da semana ("Mudar foco"). */
export function useWeeklyFocusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      weekStart: string;
      projectId: string;
      stageId?: string | null;
    }) => upsertWeeklyFocus(browserSupabase(), input),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
  });
}

/** Tarefas finitas concluídas no dia `today` (fuso de Brasília). */
export function useCompletedToday(today: string) {
  return useQuery({
    queryKey: queryKeys.tasks.completedToday(today),
    queryFn: () => listCompletedToday(browserSupabase(), today),
    refetchOnWindowFocus: true,
  });
}

/** Preferências da tela Configurações (salvas na tabela `settings`). */
export function usePreferences() {
  return useQuery({
    queryKey: queryKeys.settings.preferences,
    queryFn: () => getPreferences(browserSupabase()),
  });
}

/** Salva preferências da tela Configurações (com atualização otimista). */
export function useSavePreferences() {
  const queryClient = useQueryClient();
  const key = queryKeys.settings.preferences;
  return useMutation({
    mutationFn: (patch: Partial<AppPreferences>) =>
      savePreferences(browserSupabase(), patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<AppPreferences>(key);
      if (previous) {
        queryClient.setQueryData<AppPreferences>(key, {
          ...previous,
          ...patch,
          statusLabels: {
            ...previous.statusLabels,
            ...(patch.statusLabels ?? {}),
          },
          effortLabels: {
            ...previous.effortLabels,
            ...(patch.effortLabels ?? {}),
          },
        });
      }
      return { previous };
    },
    onError: (_err, _patch, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast.error("Não foi possível salvar a preferência.");
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all }),
  });
}

/** Lista as rotinas do usuário (tarefas avulsas recorrentes). */
export function useRoutines() {
  return useQuery({
    queryKey: queryKeys.tasks.routines,
    queryFn: () => listRoutines(browserSupabase()),
    refetchOnWindowFocus: true,
  });
}

export type RoutineAction =
  | { type: "create"; title: string; recurrence: Recurrence }
  | { type: "update-recurrence"; id: string; recurrence: Recurrence }
  | { type: "delete"; id: string };

/** Cria, altera a frequência ou remove uma rotina recorrente. */
export function useRoutineMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: RoutineAction) => {
      const sb = browserSupabase();
      switch (action.type) {
        case "create":
          await createRoutine(sb, {
            title: action.title,
            recurrence: action.recurrence,
          });
          return;
        case "update-recurrence":
          await updateRoutineRecurrence(sb, action.id, action.recurrence);
          return;
        case "delete":
          await deleteRoutine(sb, action.id);
          return;
      }
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
  });
}
