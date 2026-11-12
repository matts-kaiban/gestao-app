"use client";

import { useState } from "react";
import { Kanban } from "@/components/tasks/Kanban";
import { KanbanFilterChips } from "@/components/tasks/KanbanFilterChips";
import { useOpenTaskDetail } from "@/components/tasks/TaskDetailProvider";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useBoardTasks, useProjects } from "@/lib/data/hooks";

/** Kanban geral: tarefas dos projetos ativos, com filtro por projeto. */
export function GeneralKanban() {
  const [projectId, setProjectId] = useState<string | undefined>();
  const board = useBoardTasks();
  const projects = useProjects({ status: ["active"] });
  const openTaskDetail = useOpenTaskDetail();

  if (board.isPending || projects.isPending) {
    return (
      <p role="status" className="text-body-l text-on-surface-variant">
        Carregando kanban…
      </p>
    );
  }
  if (board.isError || projects.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body-l text-on-surface">
          Não foi possível carregar o kanban.
        </p>
        <Button
          variant="tonal"
          onClick={() => {
            void board.refetch();
            void projects.refetch();
          }}
        >
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (projects.data.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-[30px] border border-black/5 bg-[#fafbf8] py-12 text-center text-[#777b74] shadow-2xs">
        <Icon name="view_kanban" size={40} />
        <p className="text-base font-semibold text-[#191c18]">
          Nenhum projeto ativo
        </p>
        <p className="text-xs">
          As tarefas dos projetos ativos aparecem aqui.
        </p>
      </div>
    );
  }

  // Projeto que deixou de estar ativo enquanto filtrado: volta para todos.
  const activeProject = projects.data.some((p) => p.id === projectId)
    ? projectId
    : undefined;

  return (
    <div className="flex flex-col gap-5 rounded-[30px] border border-black/5 bg-[#fafbf8] p-6 sm:p-[26px] shadow-2xs">
      <KanbanFilterChips
        label="Filtrar por projeto"
        allLabel="Todos os projetos"
        options={projects.data}
        value={activeProject}
        onChange={setProjectId}
      />
      <Kanban
        tasks={board.data}
        filter={{ projectId: activeProject }}
        showProject
        onOpen={openTaskDetail ?? undefined}
      />
    </div>
  );
}
