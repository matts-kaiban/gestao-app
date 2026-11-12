"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import { WeightBadge } from "@/components/m3/weight-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { useTaskMutation } from "@/lib/data/hooks";
import type { BoardTask } from "@/lib/data/board";
import { cn } from "@/lib/utils";
import { TagLabel } from "./TagLabel";

type KanbanCardProps = {
  task: BoardTask;
  /** Mostra o nome do projeto (kanban geral). */
  showProject?: boolean;
  /** Abre o detalhe da tarefa; sem ele, o título não é clicável. */
  onOpen?: (taskId: string) => void;
};

/** Card do kanban: título, peso, "Aguardando", etiquetas e (no geral) o projeto. */
export function KanbanCard({ task, showProject, onOpen }: KanbanCardProps) {
  const mutation = useTaskMutation();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { type: "task", label: `tarefa ${task.title}` },
  });
  const waiting = task.waitingOn !== null;
  const done = task.status === "done";

  const title = (
    <span
      className={cn(
        "text-body-l break-words",
        done && "text-on-surface-variant line-through",
      )}
    >
      {task.title}
    </span>
  );

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-dragging={isDragging || undefined}
      className={cn(isDragging && "relative z-10")}
    >
      <Card
        variant="elevated"
        className={cn(
          "gap-2 rounded-[18px] border border-black/5 bg-white py-2.5 pr-3 pl-1 shadow-2xs",
          isDragging && "shadow-elevation-3",
        )}
      >
        <div className="flex items-start gap-1">
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Mover tarefa ${task.title}`}
            className="state-layer flex size-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-m3-full text-on-surface-variant"
          >
            <Icon name="drag_indicator" size={20} />
          </button>
          <div className="flex min-w-0 flex-1 flex-col gap-2 pt-2">
            <div className="flex items-start justify-between gap-1">
              {onOpen ? (
                <button
                  type="button"
                  onClick={() => onOpen(task.id)}
                  className="min-w-0 flex-1 cursor-pointer text-left"
                >
                  {title}
                </button>
              ) : (
                <div className="min-w-0 flex-1">{title}</div>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="text"
                      size="icon"
                      className="-mt-1 -mr-1 size-7 text-on-surface-variant"
                    />
                  }
                >
                  <Icon
                    name="more_vert"
                    size={20}
                    label={`Mais ações para ${task.title}`}
                  />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {onOpen && (
                    <DropdownMenuItem onClick={() => onOpen(task.id)}>
                      <Icon name="edit" />
                      Editar ou mover tarefa
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() =>
                      mutation
                        .mutateAsync({ type: "delete", id: task.id })
                        .then(
                          () => toast("Tarefa apagada."),
                          () => toast.error("Não foi possível apagar a tarefa."),
                        )
                    }
                  >
                    <Icon name="delete" />
                    Apagar tarefa
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            {showProject && (
              <p className="text-label-m break-words text-on-surface-variant">
                {task.projectName}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <WeightBadge weight={task.weight} />
              {waiting && (
                <span className="inline-flex h-6 max-w-full items-center gap-1 rounded-m3-sm bg-tertiary-container px-2 text-label-m text-on-tertiary-container">
                  <Icon name="hourglass_empty" size={20} />
                  <span className="truncate">
                    {task.waitingOn
                      ? `Aguardando: ${task.waitingOn}`
                      : "Aguardando"}
                  </span>
                </span>
              )}
              {task.tags.map((tag) => (
                <TagLabel key={tag.id} name={tag.name} color={tag.color} />
              ))}
            </div>
          </div>
        </div>
      </Card>
    </li>
  );
}
