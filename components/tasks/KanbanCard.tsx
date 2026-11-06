"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { WeightBadge } from "@/components/m3/weight-badge";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import type { BoardTask } from "@/lib/data/board";
import { cn } from "@/lib/utils";
import { TagLabel } from "./TagLabel";

type KanbanCardProps = {
  task: BoardTask;
  /** Mostra o nome do projeto (kanban geral). */
  showProject?: boolean;
  /** O detalhe da tarefa (Tarefa 9) liga aqui; sem ele, o título não é clicável. */
  onOpen?: (taskId: string) => void;
};

/** Card do kanban: título, peso, "Aguardando", etiquetas e (no geral) o projeto. */
export function KanbanCard({ task, showProject, onOpen }: KanbanCardProps) {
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
          "gap-2 py-2 pr-3 pl-1",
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
            {onOpen ? (
              <button
                type="button"
                onClick={() => onOpen(task.id)}
                className="w-full cursor-pointer text-left"
              >
                {title}
              </button>
            ) : (
              title
            )}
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
