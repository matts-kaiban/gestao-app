"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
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
import { SplitTaskDialog } from "@/components/ai/SplitTaskDialog";
import { StageTasksDialog } from "@/components/ai/StageTasksDialog";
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
import {
  announcements,
  collisionDetection,
  dragData,
  sameIds,
  screenReaderInstructions,
  type DragData,
} from "./dnd-config";
import { InlineInput, TaskRow } from "./TaskRow";

type StageListProps = {
  projectId: string;
  stages: DomainStage[];
  tasks: DomainTask[];
  /** false = projeto "Não enviar para a IA": sem as ações de IA (TRD 5.4). */
  aiEnabled: boolean;
};

/** Dá para pedir à IA que divida a tarefa? (só finitas e não concluídas). */
function canSplit(task: DomainTask): boolean {
  return task.recurrence === null && task.status !== "done";
}

/**
 * Lista do projeto (P2): etapas com a porcentagem de cada uma e as tarefas
 * dentro, editáveis inline. Etapas e tarefas são reordenadas arrastando (ou
 * pelo teclado), e as tarefas podem mudar de etapa. Com a IA liberada, dá para
 * dividir uma tarefa e pedir tarefas para uma etapa (IA9), sempre com revisão.
 */
export function StageList({
  projectId,
  stages,
  tasks,
  aiEnabled,
}: StageListProps) {
  const queryClient = useQueryClient();
  const taskMutation = useTaskMutation();
  const stageMutation = useStageMutation();
  const [dragColumns, setDragColumns] = useState<Columns | null>(null);
  const [addingStage, setAddingStage] = useState(false);
  const [splitting, setSplitting] = useState<DomainTask | null>(null);
  const [suggestingFor, setSuggestingFor] = useState<DomainStage | null>(null);
  // Depois de aceitar uma sugestão para a etapa, a próxima abertura pede outra.
  const [suggestionRound, setSuggestionRound] = useState(0);
  const suggestionUsed = useRef(false);

  const openStageSuggestions = (stage: DomainStage) => {
    if (suggestionUsed.current) {
      suggestionUsed.current = false;
      setSuggestionRound((n) => n + 1);
    }
    setSuggestingFor(stage);
  };
  const splitHandler = (task: DomainTask) =>
    aiEnabled && canSplit(task) ? () => setSplitting(task) : undefined;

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
                onSuggestTasks={
                  aiEnabled ? () => openStageSuggestions(stage) : undefined
                }
                splitHandler={splitHandler}
              />
            ))}
          </ol>
        </SortableContext>

        {/* Tarefas do projeto sem etapa: editáveis, mas fora do arrastar. */}
        {unstaged.length > 0 && (
          <section
            aria-label="Sem etapa"
            className="flex flex-col gap-2 rounded-[24px] border border-black/5 bg-[#fafbf8] p-4 shadow-2xs"
          >
            <h3 className="px-1 text-sm font-semibold text-[#191c18]">
              Sem etapa
            </h3>
            <ul className="flex flex-col gap-1.5">
              {unstaged.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  sortable={false}
                  onSplit={splitHandler(task)}
                />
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

      {aiEnabled && (
        <>
          <SplitTaskDialog
            task={splitting}
            onClose={() => setSplitting(null)}
          />
          <StageTasksDialog
            stage={suggestingFor}
            round={suggestionRound}
            onAdded={() => {
              suggestionUsed.current = true;
            }}
            onClose={() => setSuggestingFor(null)}
          />
        </>
      )}
    </div>
  );
}

type StageCardProps = {
  stage: DomainStage;
  taskIds: string[];
  tasksById: Map<string, DomainTask>;
  progress: number;
  /** "Sugerir tarefas com IA"; ausente = IA desligada no projeto. */
  onSuggestTasks?: () => void;
  /** Ação "Dividir com IA" de cada tarefa (undefined = sem a ação). */
  splitHandler: (task: DomainTask) => (() => void) | undefined;
};

function StageCard({
  stage,
  taskIds,
  tasksById,
  progress,
  onSuggestTasks,
  splitHandler,
}: StageCardProps) {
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
        "rounded-[24px] border border-black/5 bg-[#fafbf8] shadow-2xs",
        isDragging && "relative z-20 shadow-elevation-3",
      )}
    >
      <section
        aria-labelledby={headingId}
        className="flex flex-col gap-2.5 p-3 pb-4"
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
              {onSuggestTasks && (
                <DropdownMenuItem
                  onClick={() => {
                    skipMenuFocus.current = true;
                    onSuggestTasks();
                  }}
                >
                  <Icon name="auto_awesome" />
                  Sugerir tarefas com IA
                </DropdownMenuItem>
              )}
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
            className="flex min-h-2 flex-col gap-1.5"
            aria-label={`Tarefas de ${name}`}
          >
            {tasks.map((task) => (
              <TaskRow key={task.id} task={task} onSplit={splitHandler(task)} />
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
