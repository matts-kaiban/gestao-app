"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAddStageTasks, useStageTasksSuggestion } from "@/lib/data/hooks";
import type { DomainStage } from "@/lib/domain/types";
import { TaskListReview } from "./TaskListReview";

type StageTasksDialogProps = {
  /** Etapa que recebe as sugestões; null fecha o diálogo. */
  stage: DomainStage | null;
  /** Muda depois de uma confirmação, para a próxima sugestão ser nova. */
  round: number;
  onAdded: () => void;
  onClose: () => void;
};

/**
 * "Sugerir tarefas com IA" (IA9): a IA olha o projeto e sugere tarefas para a
 * etapa; a pessoa revisa e as marcadas entram no fim da etapa.
 */
export function StageTasksDialog({
  stage,
  round,
  onAdded,
  onClose,
}: StageTasksDialogProps) {
  // Mantém o conteúdo durante a animação de saída.
  const [shown, setShown] = useState(stage);
  if (stage !== null && stage !== shown) setShown(stage);

  return (
    <Dialog
      open={stage !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        {shown && (
          <StageTasksBody
            key={shown.id}
            stage={shown}
            round={round}
            onDone={() => {
              onAdded();
              onClose();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function StageTasksBody({
  stage,
  round,
  onDone,
}: {
  stage: DomainStage;
  round: number;
  onDone: () => void;
}) {
  const query = useStageTasksSuggestion(stage.projectId, stage.id, round);
  const add = useAddStageTasks(stage.id);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Sugerir tarefas com IA</DialogTitle>
        <DialogDescription>
          Tarefas para a etapa “{stage.name}”. As marcadas entram no fim da
          etapa.
        </DialogDescription>
      </DialogHeader>
      <TaskListReview
        query={query}
        loadingText="A IA está pensando nas tarefas…"
        confirmLabel={(n) =>
          n === 1 ? "Adicionar 1 tarefa" : `Adicionar ${n} tarefas`
        }
        pending={add.isPending}
        onConfirm={(suggestionId, tasks) =>
          add.mutateAsync({ suggestionId, tasks }).then(
            () => {
              toast(
                tasks.length === 1
                  ? "1 tarefa adicionada."
                  : `${tasks.length} tarefas adicionadas.`,
              );
              onDone();
            },
            () => toast.error("Não foi possível adicionar as tarefas."),
          )
        }
      />
    </>
  );
}
