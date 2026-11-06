"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useTaskMutation } from "@/lib/data/hooks";
import type { BoardTask } from "@/lib/data/board";
import type { ProjectBundle } from "@/lib/data/projects";
import { queryKeys } from "@/lib/data/query-keys";
import {
  KANBAN_COLUMNS,
  filterBoardTasks,
  groupByStatus,
  withStatus,
  type KanbanFilter,
} from "@/lib/domain/kanban";
import type { TaskStatus } from "@/lib/domain/types";
import { KanbanColumn } from "./KanbanColumn";
import { kanbanKeyboardCoordinates } from "./kanban-keyboard";

type DragData = { type: "task" | "column"; label: string };

const dragData = (item: { data: { current?: unknown } } | null) =>
  item?.data.current as DragData | undefined;

const isStatus = (id: string): id is TaskStatus =>
  KANBAN_COLUMNS.some((c) => c.status === id);

/** Cards sob o ponteiro primeiro; se só a coluna está sob ele, vale a coluna. */
const collisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  const hits = pointerHits.length ? pointerHits : rectIntersection(args);
  const cardHits = hits.filter(
    (hit) => dragData(hit.data?.droppableContainer)?.type === "task",
  );
  if (cardHits.length) return cardHits;
  if (hits.length) return hits;
  return closestCenter(args);
};

const announcements: Announcements = {
  onDragStart: ({ active }) => `Pegou ${dragData(active)?.label}.`,
  onDragOver: ({ active, over }) =>
    over
      ? `${dragData(active)?.label} sobre ${dragData(over)?.label}.`
      : `${dragData(active)?.label} fora das colunas.`,
  onDragEnd: ({ active, over }) =>
    over
      ? `${dragData(active)?.label} solta em ${dragData(over)?.label}.`
      : `${dragData(active)?.label} solta sem mudar de coluna.`,
  onDragCancel: ({ active }) =>
    `Movimento de ${dragData(active)?.label} cancelado.`,
};

const screenReaderInstructions = {
  draggable:
    "Para mover, pressione espaço ou Enter. Use as setas para escolher a coluna e pressione espaço ou Enter de novo para soltar. Esc cancela.",
};

type KanbanProps = {
  tasks: BoardTask[];
  filter?: KanbanFilter;
  /** Mostra o nome do projeto em cada card (kanban geral). */
  showProject?: boolean;
  /** Abre o detalhe da tarefa (tocar no título do card). */
  onOpen?: (taskId: string) => void;
};

type DragState = { activeId: string; overStatus: TaskStatus };

/**
 * Kanban com as colunas fixas A fazer / Fazendo / Feito. Soltar um card em
 * outra coluna muda o status (Feito grava a conclusão; sair dele a limpa); a
 * ordem dentro da coluna segue a posição das tarefas. Só mostra tarefas
 * finitas: as recorrentes ficam em Hoje.
 */
export function Kanban({
  tasks,
  filter = {},
  showProject,
  onOpen,
}: KanbanProps) {
  const queryClient = useQueryClient();
  const mutation = useTaskMutation();
  const [drag, setDrag] = useState<DragState | null>(null);

  const { stageId, projectId } = filter;
  const visible = useMemo(
    () => filterBoardTasks(tasks, { stageId, projectId }),
    [tasks, stageId, projectId],
  );
  const byId = useMemo(() => new Map(visible.map((t) => [t.id, t])), [visible]);
  // Durante o arrastar, a tarefa já aparece na coluna sobre a qual está.
  const shown = useMemo(
    () =>
      drag
        ? visible.map((t) =>
            t.id === drag.activeId ? { ...t, status: drag.overStatus } : t,
          )
        : visible,
    [visible, drag],
  );
  const columns = useMemo(() => groupByStatus(shown), [shown]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: kanbanKeyboardCoordinates,
    }),
  );

  const onDragStart = ({ active }: DragStartEvent) => {
    const task = byId.get(String(active.id));
    if (task) setDrag({ activeId: task.id, overStatus: task.status });
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    const activeId = String(active.id);
    if (!over) {
      // Fora das colunas: volta para a de origem.
      const origin = byId.get(activeId)?.status;
      if (origin) setDrag({ activeId, overStatus: origin });
      return;
    }
    const overStatus = isStatus(String(over.id))
      ? (over.id as TaskStatus)
      : // Sobre outro card: a coluna em que ele está agora (com o arrastar aplicado).
        KANBAN_COLUMNS.find((c) =>
          columns[c.status].some((t) => t.id === String(over.id)),
        )?.status;
    if (overStatus) setDrag({ activeId, overStatus });
  };

  const onDragEnd = ({ active }: DragEndEvent) => {
    const id = String(active.id);
    const task = byId.get(id);
    // `onDragOver` já guardou a coluna sob o card (soltar fora não muda nada).
    const target = drag?.overStatus;
    setDrag(null);
    if (!task || !target || target === task.status) return;

    // Resultado otimista nas listas do kanban e nas centrais abertas; o
    // refetch do `onSettled` confirma (ou desfaz, se falhar).
    void queryClient.cancelQueries({ queryKey: queryKeys.tasks.boards });
    queryClient.setQueriesData<BoardTask[]>(
      { queryKey: queryKeys.tasks.boards },
      (list) => (list ? withStatus(list, id, target) : list),
    );
    queryClient.setQueriesData<ProjectBundle>(
      { queryKey: ["projects", "bundle"] },
      (bundle) =>
        bundle
          ? { ...bundle, tasks: withStatus(bundle.tasks, id, target) }
          : bundle,
    );
    mutation.mutate(
      { type: "update", id, patch: { status: target } },
      { onError: () => toast.error("Não foi possível mover a tarefa.") },
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-m text-on-surface-variant">
        Só tarefas com fim definido aparecem aqui. As recorrentes ficam em Hoje.
      </p>
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDrag(null)}
        accessibility={{ announcements, screenReaderInstructions }}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {KANBAN_COLUMNS.map(({ status, label }) => (
            <KanbanColumn
              key={status}
              status={status}
              label={label}
              tasks={columns[status]}
              showProject={showProject}
              onOpen={onOpen}
            />
          ))}
        </div>
      </DndContext>
    </div>
  );
}
