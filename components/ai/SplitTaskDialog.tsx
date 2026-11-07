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
import { useConfirmSplit, useSplitTaskSuggestion } from "@/lib/data/hooks";
import type { DomainTask } from "@/lib/domain/types";
import { TaskListReview } from "./TaskListReview";

type SplitTaskDialogProps = {
  /** Tarefa a dividir; null fecha o diálogo. */
  task: DomainTask | null;
  onClose: () => void;
};

/**
 * "Dividir com IA" (IA9): a IA sugere partes menores, a pessoa revisa e, ao
 * confirmar, a tarefa é trocada pelas partes na mesma etapa e posição.
 */
export function SplitTaskDialog({ task, onClose }: SplitTaskDialogProps) {
  // Mantém o conteúdo durante a animação de saída.
  const [shown, setShown] = useState(task);
  if (task !== null && task !== shown) setShown(task);

  return (
    <Dialog
      open={task !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        {shown && (
          <SplitTaskBody key={shown.id} task={shown} onDone={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SplitTaskBody({
  task,
  onDone,
}: {
  task: DomainTask;
  onDone: () => void;
}) {
  const query = useSplitTaskSuggestion(task.id);
  const confirm = useConfirmSplit(task.id);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Dividir com IA</DialogTitle>
        <DialogDescription>
          Partes menores para “{task.title}”. Ao confirmar, elas substituem a
          tarefa, no mesmo lugar. A primeira parte fica com a descrição, a data,
          as etiquetas e os anexos da tarefa original.
        </DialogDescription>
      </DialogHeader>
      <TaskListReview
        query={query}
        loadingText="A IA está dividindo a tarefa…"
        confirmLabel={(n) =>
          n === 1 ? "Substituir por 1 tarefa" : `Substituir por ${n} tarefas`
        }
        pending={confirm.isPending}
        onConfirm={(suggestionId, tasks) =>
          // mutateAsync: o aviso sai mesmo se a linha já sumiu pelo refetch.
          confirm.mutateAsync({ suggestionId, tasks }).then(
            () => {
              toast(
                tasks.length === 1
                  ? "Tarefa substituída."
                  : `Tarefa dividida em ${tasks.length}.`,
              );
              onDone();
            },
            () =>
              toast.error(
                "Não foi possível dividir a tarefa. Ela continua como estava.",
              ),
          )
        }
      />
    </>
  );
}
