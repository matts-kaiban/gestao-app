"use client";

import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTaskMutation } from "@/lib/data/hooks";
import { currentStage } from "@/lib/domain/next-task";
import type { DomainStage, DomainTask, Weight } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { WEIGHT_LABELS } from "./TaskRow";

type NewTaskDialogProps = {
  projectId: string;
  stages: DomainStage[];
  tasks: DomainTask[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const CHIP =
  "cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors";
const chipState = (active: boolean) =>
  active
    ? "bg-[#171916] text-white"
    : "bg-[#f0f1ed] text-[#171916] hover:bg-[#e2e5de]";

/**
 * "Nova tarefa" do topo da central: título, etapa (começa na etapa atual, a da
 * próxima tarefa) e esforço.
 */
export function NewTaskDialog({
  projectId,
  stages,
  tasks,
  open,
  onOpenChange,
}: NewTaskDialogProps) {
  const titleId = useId();
  const mutation = useTaskMutation();
  const ordered = [...stages].sort((a, b) => a.position - b.position);
  const defaultStage = currentStage(stages, tasks)?.id ?? ordered[0]?.id ?? "";
  const [title, setTitle] = useState("");
  const [chosenStage, setStageId] = useState(defaultStage);
  // Etapa apagada enquanto escolhida (ou ainda sem etapas): "Sem etapa".
  const stageId = ordered.some((s) => s.id === chosenStage) ? chosenStage : "";
  const [weight, setWeight] = useState<Weight>(1);

  // O diálogo abre pelo pai (`open`); ao fechar, volta tudo ao padrão.
  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setTitle("");
      setStageId(defaultStage);
      setWeight(1);
    }
    onOpenChange(next);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    mutation.mutate(
      {
        type: "create",
        input: { title: trimmed, projectId, stageId: stageId || null, weight },
      },
      {
        onSuccess: () => {
          handleOpenChange(false);
          toast("Tarefa criada.");
        },
        onError: () => toast.error("Não foi possível criar a tarefa."),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Nova tarefa</DialogTitle>
            <DialogDescription>
              A tarefa entra no fim da etapa escolhida.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={titleId}
              className="text-xs font-semibold text-[#191c18]"
            >
              Título
            </label>
            <input
              id={titleId}
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="O que precisa ser feito?"
              className="h-11 w-full rounded-[14px] border border-[#e2e5de] bg-white px-3.5 text-sm text-[#171916] outline-none placeholder:text-[#777b74] focus-visible:border-[#171916]"
            />
          </div>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-xs font-semibold text-[#191c18]">
              Etapa
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {ordered.map((stage) => (
                <button
                  key={stage.id}
                  type="button"
                  aria-pressed={stageId === stage.id}
                  onClick={() => setStageId(stage.id)}
                  className={cn(CHIP, chipState(stageId === stage.id))}
                >
                  {stage.name}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={stageId === ""}
                onClick={() => setStageId("")}
                className={cn(CHIP, chipState(stageId === ""))}
              >
                Sem etapa
              </button>
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-xs font-semibold text-[#191c18]">
              Esforço
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {([1, 2, 3] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={weight === w}
                  onClick={() => setWeight(w)}
                  className={cn(CHIP, chipState(weight === w))}
                >
                  {WEIGHT_LABELS[w]}
                </button>
              ))}
            </div>
          </fieldset>

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="text" />}>
              Cancelar
            </DialogClose>
            <Button
              type="submit"
              disabled={mutation.isPending || !title.trim()}
            >
              Criar tarefa
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
