"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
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
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { LinearProgress } from "@/components/m3/linear-progress";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { useStageMutation, useTaskMutation } from "@/lib/data/hooks";
import type { ProjectBundle } from "@/lib/data/projects";
import { queryKeys } from "@/lib/data/query-keys";
import { stageProgress } from "@/lib/domain/progress";
import {
  applyColumns,
  applyStageOrder,
  columnsFromTasks,
  findColumn,
  moveAcross,
  reorderIds,
  type Columns,
} from "@/lib/domain/reorder";
import type { DomainStage, DomainTask } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { InlineInput, TaskRow } from "./TaskRow";

type DragData = { type: "stage" | "task"; label: string };

const dragData = (item: { data: { current?: unknown } } | null) =>
  item?.data.current as DragData | undefined;

/**
 * Tarefas sobre tarefas primeiro (para soltar entre elas); se o ponteiro só
 * está sobre a etapa, a tarefa vai para o fim dela. Etapas só colidem com etapas.
 */
const collisionDetection: CollisionDetection = (args) => {
  if (dragData(args.active)?.type === "stage") {
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (c) => dragData(c)?.type === "stage",
      ),
    });
  }
  const pointerHits = pointerWithin(args);
  const hits = pointerHits.length ? pointerHits : rectIntersection(args);
  const taskHits = hits.filter(
    (hit) => dragData(hit.data?.droppableContainer)?.type === "task",
  );
  if (taskHits.length) return taskHits;
  if (hits.length) return hits;
  return closestCenter(args);
};

const announcements: Announcements = {
  onDragStart: ({ active }) => `Pegou ${dragData(active)?.label}.`,
  onDragOver: ({ active, over }) =>
    over
      ? `${dragData(active)?.label} sobre ${dragData(over)?.label}.`
      : `${dragData(active)?.label} fora de uma etapa.`,
  onDragEnd: ({ active, over }) =>
    over
      ? `${dragData(active)?.label} solta em ${dragData(over)?.label}.`
      : `${dragData(active)?.label} solta sem mudar de lugar.`,
  onDragCancel: ({ active }) =>
    `Movimento de ${dragData(active)?.label} cancelado.`,
};

const screenReaderInstructions = {
  draggable:
    "Para mover, pressione espaço ou Enter. Use as setas para escolher o lugar e pressione espaço ou Enter de novo para soltar. Esc cancela.",
};

const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

type StageListProps = {
  projectId: string;
  stages: DomainStage[];
  tasks: DomainTask[];
};

/**
 * Lista do projeto (P2): etapas com a porcentagem de cada uma e as tarefas
 * dentro, editáveis inline. Etapas e tarefas são reordenadas arrastando (ou
 * pelo teclado), e as tarefas podem mudar de etapa.
 */
export function StageList({ projectId, stages, tasks }: StageListProps) {
  const queryClient = useQueryClient();
  const taskMutation = useTaskMutation();
  const stageMutation = useStageMutation();
  const [dragColumns, setDragColumns] = useState<Columns | null>(null);
  const [addingStage, setAddingStage] = useState(false);

  const orderedStages = useMemo(
    () => [...stages].sort((a, b) => a.position - b.position),
    [stages],
  );
  const serverColumns = useMemo(
    () => columnsFromTasks(orderedStages, tasks),
    [orderedStages, tasks],
  );
  const tasksById = useMemo(
    () => new Map(tasks.map((t) => [t.id, t])),
    [tasks],
  );
  const columns = dragColumns ?? serverColumns;
  const unstaged = tasks
    .filter((t) => t.stageId === null)
    .sort((a, b) => a.position - b.position);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const bundleKey = queryKeys.projects.bundle(projectId);
  const setBundle = (fn: (b: ProjectBundle) => ProjectBundle) => {
    void queryClient.cancelQueries({ queryKey: bundleKey });
    queryClient.setQueryData<ProjectBundle>(bundleKey, (b) => (b ? fn(b) : b));
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    if (dragData(active)?.type === "task") setDragColumns(serverColumns);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (dragData(active)?.type !== "task" || !over) return;
    const translated = active.rect.current.translated;
    const below =
      translated !== null &&
      translated.top > over.rect.top + over.rect.height / 2;
    setDragColumns((cols) =>
      moveAcross(
        cols ?? serverColumns,
        String(active.id),
        String(over.id),
        below,
      ),
    );
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const type = dragData(active)?.type;
    const activeId = String(active.id);
    const overId = over ? String(over.id) : null;

    if (type === "stage") {
      if (!overId || overId === activeId) return;
      const ids = reorderIds(
        orderedStages.map((s) => s.id),
        activeId,
        overId,
      );
      setBundle((b) => ({ ...b, stages: applyStageOrder(b.stages, ids) }));
      stageMutation.mutate(
        { type: "reorder", projectId, orderedIds: ids },
        { onError: () => toast.error("Não foi possível reordenar as etapas.") },
      );
      return;
    }

    const cols = dragColumns ?? serverColumns;
    setDragColumns(null);
    if (type !== "task" || !overId) return;
    const to = findColumn(cols, activeId);
    if (!to) return;
    const ids =
      overId !== to && findColumn(cols, overId) === to
        ? reorderIds(cols[to], activeId, overId)
        : cols[to];
    const from = tasksById.get(activeId)?.stageId;
    if (from === to && sameIds(ids, serverColumns[to])) return;

    setBundle((b) => ({
      ...b,
      tasks: applyColumns(b.tasks, { ...cols, [to]: ids }),
    }));
    taskMutation.mutate(
      from === to
        ? { type: "reorder", stageId: to, orderedIds: ids }
        : { type: "move", id: activeId, stageId: to, orderedIds: ids },
      { onError: () => toast.error("Não foi possível mover a tarefa.") },
    );
  };

  const createStage = (name: string) =>
    stageMutation.mutate(
      { type: "create", input: { projectId, name } },
      { onError: () => toast.error("Não foi possível criar a etapa.") },
    );

  return (
    <div className="flex flex-col gap-4">
      {orderedStages.length === 0 && !addingStage && (
        <p className="text-body-m text-on-surface-variant">
          Nenhuma etapa ainda. Crie a primeira para organizar as tarefas.
        </p>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragColumns(null)}
        accessibility={{ announcements, screenReaderInstructions }}
      >
        <SortableContext
          items={orderedStages.map((s) => s.id)}
          strategy={verticalListSortingStrategy}
        >
          <ol className="flex flex-col gap-4" aria-label="Etapas do projeto">
            {orderedStages.map((stage) => (
              <StageCard
                key={stage.id}
                stage={stage}
                taskIds={columns[stage.id] ?? []}
                tasksById={tasksById}
                progress={stageProgress(stage.id, tasks)}
              />
            ))}
          </ol>
        </SortableContext>

        {/* Tarefas do projeto sem etapa: editáveis, mas fora do arrastar. */}
        {unstaged.length > 0 && (
          <section
            aria-label="Sem etapa"
            className="flex flex-col gap-2 rounded-m3-md border border-outline-variant p-3"
          >
            <h3 className="px-1 text-title-m">Sem etapa</h3>
            <ul className="flex flex-col">
              {unstaged.map((task) => (
                <TaskRow key={task.id} task={task} sortable={false} />
              ))}
            </ul>
          </section>
        )}
      </DndContext>

      {addingStage ? (
        <InlineInput
          label="Nome da nova etapa"
          placeholder="Nome da etapa"
          onSubmit={createStage}
          onClose={() => setAddingStage(false)}
        />
      ) : (
        <Button
          variant="outlined"
          className="self-start"
          onClick={() => setAddingStage(true)}
        >
          <Icon name="add" size={20} />
          Nova etapa
        </Button>
      )}
    </div>
  );
}

type StageCardProps = {
  stage: DomainStage;
  taskIds: string[];
  tasksById: Map<string, DomainTask>;
  progress: number;
};

function StageCard({ stage, taskIds, tasksById, progress }: StageCardProps) {
  const headingId = useId();
  const stageMutation = useStageMutation();
  const taskMutation = useTaskMutation();
  const [renaming, setRenaming] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const skipMenuFocus = useRef(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: stage.id,
    data: { type: "stage", label: `etapa ${stage.name}` } satisfies DragData,
  });

  const pendingName =
    stageMutation.isPending && stageMutation.variables?.type === "update"
      ? stageMutation.variables.patch.name
      : undefined;
  const name = pendingName ?? stage.name;
  const tasks = taskIds.flatMap((id) => tasksById.get(id) ?? []);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-dragging={isDragging || undefined}
      className={cn(
        "rounded-m3-md border border-outline-variant bg-surface",
        isDragging && "relative z-20 shadow-elevation-3",
      )}
    >
      <section
        aria-labelledby={headingId}
        className="flex flex-col gap-2 p-2 pb-3"
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Reordenar etapa ${name}`}
            className="state-layer flex size-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-m3-full text-on-surface-variant"
          >
            <Icon name="drag_indicator" size={20} />
          </button>
          <div className="min-w-0 flex-1">
            {renaming ? (
              <InlineInput
                label="Nome da etapa"
                initialValue={stage.name}
                onSubmit={(newName) =>
                  stageMutation.mutate(
                    { type: "update", id: stage.id, patch: { name: newName } },
                    {
                      onError: () =>
                        toast.error("Não foi possível renomear a etapa."),
                    },
                  )
                }
                onClose={() => setRenaming(false)}
              />
            ) : (
              <h3 id={headingId} className="text-title-m break-words">
                {name}
              </h3>
            )}
          </div>
          <span className="shrink-0 text-label-l text-on-surface-variant">
            {progress}%
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="text"
                  size="icon"
                  className="text-on-surface-variant"
                />
              }
            >
              <Icon name="more_vert" label={`Ações da etapa ${name}`} />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              finalFocus={() => {
                const skip = skipMenuFocus.current;
                skipMenuFocus.current = false;
                return !skip;
              }}
            >
              <DropdownMenuItem
                onClick={() => {
                  skipMenuFocus.current = true;
                  setRenaming(true);
                }}
              >
                <Icon name="edit" />
                Renomear etapa
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Icon name="delete" />
                Apagar etapa
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <LinearProgress
          value={progress}
          label={`Progresso da etapa ${name}: ${progress}%`}
          className="px-3"
        />

        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          <ul
            className="flex min-h-2 flex-col"
            aria-label={`Tarefas de ${name}`}
          >
            {tasks.map((task) => (
              <TaskRow key={task.id} task={task} />
            ))}
          </ul>
        </SortableContext>

        {addingTask ? (
          <div className="pl-10">
            <InlineInput
              label="Título da nova tarefa"
              placeholder="Nova tarefa (Enter para salvar)"
              keepOpen
              onSubmit={(title) =>
                taskMutation.mutate(
                  {
                    type: "create",
                    input: {
                      title,
                      projectId: stage.projectId,
                      stageId: stage.id,
                    },
                  },
                  {
                    onError: () =>
                      toast.error("Não foi possível criar a tarefa."),
                  },
                )
              }
              onClose={() => setAddingTask(false)}
            />
          </div>
        ) : (
          <Button
            variant="text"
            className="ml-8 self-start"
            onClick={() => setAddingTask(true)}
          >
            <Icon name="add" size={20} />
            Nova tarefa
          </Button>
        )}
      </section>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apagar a etapa “{name}”?</DialogTitle>
            <DialogDescription>
              {tasks.length === 0
                ? "A etapa não tem tarefas."
                : tasks.length === 1
                  ? "A tarefa desta etapa também será apagada."
                  : `As ${tasks.length} tarefas desta etapa também serão apagadas.`}{" "}
              Isso não pode ser desfeito.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="text" />}>
              Cancelar
            </DialogClose>
            <Button
              variant="text"
              className="text-error"
              disabled={stageMutation.isPending}
              // mutateAsync: o aviso sai mesmo com a etapa já desmontada pelo refetch.
              onClick={() =>
                stageMutation
                  .mutateAsync({ type: "delete", id: stage.id })
                  .then(
                    () => {
                      setConfirmDelete(false);
                      toast("Etapa apagada.");
                    },
                    () => toast.error("Não foi possível apagar a etapa."),
                  )
              }
            >
              Apagar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}
