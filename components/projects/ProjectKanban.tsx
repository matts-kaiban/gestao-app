"use client";

import { useState } from "react";
import { Kanban } from "@/components/tasks/Kanban";
import { KanbanFilterChips } from "@/components/tasks/KanbanFilterChips";
import { useOpenTaskDetail } from "@/components/tasks/TaskDetailProvider";
import { Button } from "@/components/ui/button";
import { useBoardTasks } from "@/lib/data/hooks";
import type { DomainStage } from "@/lib/domain/types";

/** Kanban do projeto, com filtro por etapa. */
export function ProjectKanban({
  projectId,
  stages,
}: {
  projectId: string;
  stages: DomainStage[];
}) {
  const [stageId, setStageId] = useState<string | undefined>();
  const { data, isPending, isError, refetch } = useBoardTasks(projectId);
  const openTaskDetail = useOpenTaskDetail();
  // Etapa apagada enquanto filtrada: volta para todas.
  const activeStage = stages.some((s) => s.id === stageId)
    ? stageId
    : undefined;

  if (isPending) {
    return (
      <p role="status" className="text-body-l text-on-surface-variant">
        Carregando kanban…
      </p>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body-l text-on-surface">
          Não foi possível carregar o kanban.
        </p>
        <Button variant="tonal" onClick={() => refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {stages.length > 0 && (
        <KanbanFilterChips
          label="Filtrar por etapa"
          allLabel="Todas as etapas"
          options={[...stages].sort((a, b) => a.position - b.position)}
          value={activeStage}
          onChange={setStageId}
        />
      )}
      <Kanban
        tasks={data}
        filter={{ stageId: activeStage, projectId }}
        onOpen={openTaskDetail ?? undefined}
      />
    </div>
  );
}
