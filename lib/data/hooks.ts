"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createBrowserSupabase } from "@/lib/supabase/client";
import type { DomainTask } from "@/lib/domain/types";
import type { ProjectStatus, Sb } from "./mappers";
import { getProjectBundle, listProjects } from "./projects";
import { queryKeys } from "./query-keys";
import {
  createTask,
  deleteTask,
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

export type TaskAction =
  | { type: "create"; input: TaskInput }
  | { type: "update"; id: string; patch: TaskPatch }
  | { type: "delete"; id: string }
  | { type: "reorder"; stageId: string; orderedIds: string[] };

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
  }
}

/** Cria, altera, apaga ou reordena tarefas e atualiza projetos e listas de tarefas. */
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
