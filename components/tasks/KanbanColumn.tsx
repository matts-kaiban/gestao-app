"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, type SortingStrategy } from "@dnd-kit/sortable";
import type { BoardTask } from "@/lib/data/board";
import type { TaskStatus } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { KanbanCard } from "./KanbanCard";

/** A ordem da coluna vem da posição das tarefas: os cards não se deslocam ao arrastar. */
const fixedOrder: SortingStrategy = () => null;

type KanbanColumnProps = {
  status: TaskStatus;
  label: string;
  tasks: BoardTask[];
  showProject?: boolean;
  onOpen?: (taskId: string) => void;
};

/** Coluna do kanban: o título com a contagem e os cards (soltar em cima dela muda o status). */
export function KanbanColumn({
  status,
  label,
  tasks,
  showProject,
  onOpen,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: { type: "column", label: `coluna ${label}` },
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={label}
      data-status={status}
      className={cn(
        "flex min-h-40 flex-col gap-3 rounded-m3-lg bg-surface-container p-3 transition-colors duration-(--md-sys-motion-duration-short4) ease-standard",
        isOver && "bg-secondary-container/40",
      )}
    >
      <h2 className="flex items-center justify-between px-1 text-title-m">
        {label}
        <span className="text-label-l text-on-surface-variant">
          {tasks.length}
        </span>
      </h2>
      <SortableContext items={tasks.map((t) => t.id)} strategy={fixedOrder}>
        <ul
          className="flex flex-1 flex-col gap-3"
          aria-label={`Tarefas em ${label}`}
        >
          {tasks.map((task) => (
            <KanbanCard
              key={task.id}
              task={task}
              showProject={showProject}
              onOpen={onOpen}
            />
          ))}
        </ul>
      </SortableContext>
    </section>
  );
}
