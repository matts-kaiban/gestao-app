"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createBrowserSupabase } from "@/lib/supabase/client";
import type { DomainTask } from "@/lib/domain/types";
import { listBoardTasks } from "./board";
import { listCategories } from "./categories";
import type { ProjectStatus, Sb } from "./mappers";
import {
  createProject,
  createProjectLink,
  deleteProjectLink,
  getProjectBundle,
  listProjects,
  updateProject,
  type ProjectInput,
  type ProjectLinkInput,
  type ProjectPatch,
} from "./projects";
import { queryKeys } from "./query-keys";
import {
  createStage,
  deleteStage,
  reorderStages,
  updateStage,
  type StageInput,
  type StagePatch,
} from "./stages";
import {
  createTask,
  deleteTask,
  moveTaskToStage,
  reorderTasks,
  updateTask,
  type TaskInput,
  type TaskPatch,
} from "./tasks";

// O cliente é criado só quando a consulta roda (no navegador), nunca na
// pré-renderização. createBrowserClient já reaproveita uma instância única.
const browserSupabase = (): Sb => createBrowserSupabase();

export function useProjects(opts: { status?: ProjectStatus[] } = {}) {
  return useQuery({
    queryKey: queryKeys.projects.list(opts.status),
    queryFn: () => listProjects(browserSupabase(), opts),
    refetchOnWindowFocus: true,
  });
}

export function useProjectBundle(id: string) {
  return useQuery({
    queryKey: queryKeys.projects.bundle(id),
    queryFn: () => getProjectBundle(browserSupabase(), id),
    refetchOnWindowFocus: true,
  });
}

/** Tarefas do kanban: as de um projeto, ou as dos projetos ativos (sem `projectId`). */
export function useBoardTasks(projectId?: string) {
  return useQuery({
    queryKey: queryKeys.tasks.board(projectId),
    queryFn: () => listBoardTasks(browserSupabase(), { projectId }),
    refetchOnWindowFocus: true,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories.all,
    queryFn: () => listCategories(browserSupabase()),
  });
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

export type ProjectLinkAction =
  { type: "create"; input: ProjectLinkInput } | { type: "delete"; id: string };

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
