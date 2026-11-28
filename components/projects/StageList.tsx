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
  normalizeSearch,
  stageState,
  type StageState,
} from "@/lib/domain/project-summary";
import {
  applyColumns,
  applyStageOrder,
  columnsFromTasks,
  findColumn,
  moveAcross,
  reorderIds,
  type Columns,
} from "@/lib/domain/reorder";
import type { DomainStage, DomainTask, Weight } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import {
  announcements,
  collisionDetection,
  dragData,
  sameIds,
  screenReaderInstructions,
  type DragData,
} from "./dnd-config";
import { STATUS_DOT } from "./ProjectSummary";
import { InlineInput, TaskRow } from "./TaskRow";

/** Filtros da lista (chips, busca e esforço), aplicados só no navegador. */
export type TaskFilter = {
  status: "all" | "open" | "done";
  query: string;
  weight: Weight | null;
};

export const NO_FILTER: TaskFilter = { status: "all", query: "", weight: null };

export function isFiltering(filter: TaskFilter): boolean {
  return (
    filter.status !== "all" ||
    normalizeSearch(filter.query) !== "" ||
    filter.weight !== null
  );
}

function matches(task: DomainTask, filter: TaskFilter, query: string): boolean {
  if (filter.status === "open" && task.status === "done") return false;
  if (filter.status === "done" && task.status !== "done") return false;
  if (filter.weight !== null && task.weight !== filter.weight) return false;
  return query === "" || normalizeSearch(task.title).includes(query);
}

/** Prazo mais cedo primeiro; sem prazo no fim (mantém a ordem manual no empate). */
function byDueDate(a: DomainTask, b: DomainTask): number {
  if (a.dueDate === b.dueDate) return 0;
  if (a.dueDate === null) return 1;
  if (b.dueDate === null) return -1;
  return a.dueDate < b.dueDate ? -1 : 1;
}

type StageListProps = {
  projectId: string;
  stages: DomainStage[];
  tasks: DomainTask[];
  /** false = projeto "Não enviar para a IA": sem as ações de IA (TRD 5.4). */
  aiEnabled: boolean;
  filter?: TaskFilter;
  /** Ordena as tarefas de cada etapa pelo prazo (só a exibição). */
  sortByDue?: boolean;
  onToggleSortByDue?: () => void;
  /** Campo "Nova etapa" aberto (o botão fica no topo do painel). */
  addingStage: boolean;
  onAddingStageChange: (adding: boolean) => void;
};

/** Dá para pedir à IA que divida a tarefa? (só finitas e não concluídas). */
function canSplit(task: DomainTask): boolean {
  return task.recurrence === null && task.status !== "done";
}

/**
 * Lista do projeto (P2, Figma "Lista de etapas"): cada etapa é um grupo que
 * recolhe/expande (as já concluídas começam recolhidas), com as tarefas
 * editáveis inline. Etapas e tarefas são reordenadas arrastando (ou pelo
 * teclado) e as tarefas podem mudar de etapa; com filtro ou ordem por prazo o
 * arrastar fica desligado. Com a IA liberada, dá para dividir uma tarefa e
 * pedir tarefas para uma etapa (IA9), sempre com revisão.
 */
export function StageList({
  projectId,
  stages,
  tasks,
  aiEnabled,
  filter = NO_FILTER,
  sortByDue = false,
  onToggleSortByDue,
  addingStage,
  onAddingStageChange,
}: StageListProps) {
  const queryClient = useQueryClient();
  const taskMutation = useTaskMutation();
  const stageMutation = useStageMutation();
  const [dragColumns, setDragColumns] = useState<Columns | null>(null);
  const [splitting, setSplitting] = useState<DomainTask | null>(null);
  const [suggestingFor, setSuggestingFor] = useState<DomainStage | null>(null);
  // Depois de aceitar uma sugestão para a etapa, a próxima abertura pede outra.
  const [suggestionRound, setSuggestionRound] = useState(0);
  const suggestionUsed = useRef(false);
  // Etapas já concluídas quando a tela abriu começam recolhidas; concluir a
  // última tarefa depois não recolhe a etapa de repente.
  const [collapsed, setCollapsed] = useState<Set<string>>(
    () =>
      new Set(
        stages
          .filter((s) => stageState(s.id, tasks) === "done")
          .map((s) => s.id),
      ),
  );

  const openStageSuggestions = (stage: DomainStage) => {
    if (suggestionUsed.current) {
      suggestionUsed.current = false;
      setSuggestionRound((n) => n + 1);
    }
    setSuggestingFor(stage);
  };
  const splitHandler = (task: DomainTask) =>
    aiEnabled && canSplit(task) ? () => setSplitting(task) : undefined;

  const filtering = isFiltering(filter);
  const query = normalizeSearch(filter.query);
  const dragLocked = filtering || sortByDue;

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

  /** Ids a mostrar, já filtrados e (se pedido) ordenados pelo prazo. */
  const visible = (ids: string[]): string[] => {
    if (!filtering && !sortByDue) return ids;
    let list = ids.flatMap((id) => tasksById.get(id) ?? []);
    if (filtering) list = list.filter((t) => matches(t, filter, query));
    if (sortByDue) list = [...list].sort(byDueDate);
    return list.map((t) => t.id);
  };

  const unstaged = visible(
    tasks
      .filter((t) => t.stageId === null)
      .sort((a, b) => a.position - b.position)
      .map((t) => t.id),
  ).flatMap((id) => tasksById.get(id) ?? []);

  const shownStages = orderedStages
    .map((stage) => ({ stage, ids: visible(columns[stage.id] ?? []) }))
    // Filtrando, some a etapa sem nenhuma tarefa que combine.
    .filter(({ ids }) => !filtering || ids.length > 0);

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

  const toggle = (stageId: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(stageId)) next.delete(stageId);
      else next.add(stageId);
      return next;
    });

  const nothingFound =
    filtering && shownStages.length === 0 && unstaged.length === 0;

  return (
    <div className="flex flex-col gap-2.5">
      {/* Cabeçalho das colunas (Figma "Cabeçalho da tabela"). */}
      <div className="hidden items-center gap-4 px-6 text-xs leading-[1.5] font-medium text-[#777b74] sm:flex">
        <span className="min-w-0 flex-1 pl-[30px]">Tarefa</span>
        <span className="w-[150px] shrink-0">Esforço</span>
        <span className="w-[84px] shrink-0">
          {onToggleSortByDue ? (
            <button
              type="button"
              aria-pressed={sortByDue}
              aria-label="Ordenar tarefas pelo prazo"
              onClick={onToggleSortByDue}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-full hover:text-[#171916]",
                sortByDue && "text-[#171916]",
              )}
            >
              Prazo
              <Icon
                name="arrow_downward"
                size={20}
                className={cn("text-[14px]!", !sortByDue && "opacity-50")}
              />
            </button>
          ) : (
            "Prazo"
          )}
        </span>
        <span className="w-5 shrink-0" />
      </div>

      {orderedStages.length === 0 && !addingStage && unstaged.length === 0 && (
        <p className="rounded-[20px] bg-[#f0f1ed] px-4 py-6 text-center text-sm text-[#777b74]">
          Nenhuma etapa ainda. Crie a primeira para organizar as tarefas.
        </p>
      )}
      {nothingFound && (
        <p
          role="status"
          className="rounded-[20px] bg-[#f0f1ed] px-4 py-6 text-center text-sm text-[#777b74]"
        >
          Nenhuma tarefa encontrada com esses filtros.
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
          items={shownStages.map(({ stage }) => stage.id)}
          strategy={verticalListSortingStrategy}
        >
          <ol className="flex flex-col gap-2.5" aria-label="Etapas do projeto">
            {shownStages.map(({ stage, ids }) => (
              <StageGroup
                key={stage.id}
                stage={stage}
                taskIds={ids}
                tasksById={tasksById}
                totalTasks={(columns[stage.id] ?? []).length}
                progress={stageProgress(stage.id, tasks)}
                state={stageState(stage.id, tasks)}
                expanded={filtering || !collapsed.has(stage.id)}
                onToggle={filtering ? undefined : () => toggle(stage.id)}
                onExpand={() =>
                  setCollapsed((prev) => {
                    const next = new Set(prev);
                    next.delete(stage.id);
                    return next;
                  })
                }
                dragLocked={dragLocked}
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
            className="flex flex-col gap-1 rounded-[20px] bg-[#f0f1ed] p-2"
          >
            <h3 className="flex items-center gap-2 px-2 py-1.5 text-base font-medium text-[#171916]">
              <span aria-hidden className="size-2 rounded-full bg-[#c9cec3]" />
              Sem etapa
              <span className="text-xs font-normal text-[#777b74]">
                {unstaged.length}
              </span>
            </h3>
            <ul className="flex flex-col gap-1">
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

      {addingStage && (
        <div className="rounded-[20px] bg-[#f0f1ed] p-2">
          <InlineInput
            label="Nome da nova etapa"
            placeholder="Nome da etapa (Enter para salvar)"
            onSubmit={createStage}
            onClose={() => onAddingStageChange(false)}
            className="h-10 rounded-[14px] border-[#e2e5de] bg-white text-sm"
          />
        </div>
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

type StageGroupProps = {
  stage: DomainStage;
  /** Tarefas mostradas (já filtradas/ordenadas). */
  taskIds: string[];
  tasksById: Map<string, DomainTask>;
  /** Todas as tarefas da etapa (o "N" do cabeçalho e o aviso ao apagar). */
  totalTasks: number;
  progress: number;
  state: StageState;
  expanded: boolean;
  /** Recolher/expandir pelo nome; ausente = filtrando (sempre aberta). */
  onToggle?: () => void;
  onExpand: () => void;
  dragLocked: boolean;
  /** "Sugerir tarefas com IA"; ausente = IA desligada no projeto. */
  onSuggestTasks?: () => void;
  /** Ação "Dividir com IA" de cada tarefa (undefined = sem a ação). */
  splitHandler: (task: DomainTask) => (() => void) | undefined;
};

function StageGroup({
  stage,
  taskIds,
  tasksById,
  totalTasks,
  progress,
  state,
  expanded,
  onToggle,
  onExpand,
  dragLocked,
  onSuggestTasks,
  splitHandler,
}: StageGroupProps) {
  const headingId = useId();
  const listId = useId();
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
    disabled: dragLocked,
  });

  const pendingName =
    stageMutation.isPending && stageMutation.variables?.type === "update"
      ? stageMutation.variables.patch.name
      : undefined;
  const name = pendingName ?? stage.name;
  const tasks = taskIds.flatMap((id) => tasksById.get(id) ?? []);
  const startAddingTask = () => {
    onExpand();
    setAddingTask(true);
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-dragging={isDragging || undefined}
      className={cn(
        "group/stage relative rounded-[20px] bg-[#f0f1ed]",
        isDragging && "z-20 shadow-[0_16px_40px_rgba(23,26,23,0.14)]",
      )}
    >
      <section
        aria-labelledby={headingId}
        className="flex flex-col gap-1 p-2"
      >
        <div className="flex min-h-9 items-center justify-between gap-2 px-2 py-1.5">
          {!dragLocked && (
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              {...listeners}
              aria-label={`Reordenar etapa ${name}`}
              className="absolute top-4 left-0 flex h-5 w-4 cursor-grab touch-none items-center justify-center rounded-full text-[#777b74] transition-opacity hover:text-[#171916] focus-visible:opacity-100 sm:opacity-0 sm:group-hover/stage:opacity-100"
            >
              <Icon name="drag_indicator" size={20} className="text-[14px]!" />
            </button>
          )}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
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
                className="h-9 rounded-[12px] border-[#e2e5de] bg-white text-sm"
              />
            ) : (
              <h3 className="min-w-0 text-base leading-[1.5] font-medium text-[#171916]">
                <button
                  type="button"
                  onClick={onToggle}
                  disabled={!onToggle}
                  aria-expanded={expanded}
                  aria-controls={listId}
                  className="flex min-w-0 cursor-pointer items-center gap-2 text-left disabled:cursor-default"
                >
                  <Icon
                    name={expanded ? "expand_more" : "chevron_right"}
                    size={20}
                    className="shrink-0 text-[#171916]"
                  />
                  <span
                    aria-hidden
                    className={cn("size-2 shrink-0 rounded-full", STATUS_DOT[state])}
                  />
                  <span id={headingId} className="min-w-0 break-words">
                    {name}
                  </span>
                </button>
              </h3>
            )}
            {!renaming && (
              <span
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
                aria-label={`Progresso da etapa ${name}: ${progress}%`}
                className="shrink-0 text-xs whitespace-nowrap text-[#777b74]"
              >
                {totalTasks} · {progress}%
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!expanded ? (
              <button
                type="button"
                onClick={onExpand}
                className="cursor-pointer text-xs font-medium text-[#777b74] hover:text-[#171916]"
              >
                <span className="hidden sm:inline">
                  Mostrar {totalTasks}{" "}
                  {state === "done"
                    ? totalTasks === 1
                      ? "tarefa concluída"
                      : "tarefas concluídas"
                    : totalTasks === 1
                      ? "tarefa"
                      : "tarefas"}
                </span>
                <span className="sm:hidden">Mostrar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startAddingTask}
                aria-label={`Adicionar tarefa em ${name}`}
                className="flex size-7 cursor-pointer items-center justify-center rounded-full text-[#777b74] hover:bg-black/5 hover:text-[#171916]"
              >
                <Icon name="add" size={20} className="text-[16px]!" />
              </button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger className="flex size-7 cursor-pointer items-center justify-center rounded-full text-[#777b74] hover:bg-black/5 hover:text-[#171916]">
                <Icon
                  name="more_vert"
                  size={20}
                  className="text-[18px]!"
                  label={`Ações da etapa ${name}`}
                />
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
                  onClick={() => {
                    skipMenuFocus.current = true;
                    startAddingTask();
                  }}
                >
                  <Icon name="add" />
                  Nova tarefa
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
        </div>

        <div id={listId} hidden={!expanded} className="flex flex-col gap-1">
          {expanded && (
            <SortableContext
              items={taskIds}
              strategy={verticalListSortingStrategy}
            >
              <ul
                className="flex min-h-1 flex-col gap-1"
                aria-label={`Tarefas de ${name}`}
              >
                {tasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    sortable={!dragLocked}
                    onSplit={splitHandler(task)}
                  />
                ))}
              </ul>
            </SortableContext>
          )}

          {expanded &&
            (addingTask ? (
              <div className="pt-1 pl-0 sm:pl-[38px]">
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
                  className="h-10 rounded-[14px] border-[#e2e5de] bg-white text-sm"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddingTask(true)}
                className="flex cursor-pointer items-center gap-1.5 self-start pt-1.5 pb-1 pl-[46px] text-sm font-medium text-[#777b74] hover:text-[#171916]"
              >
                <Icon name="add" size={20} className="text-[16px]!" />
                Nova tarefa
              </button>
            ))}
        </div>
      </section>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apagar a etapa “{name}”?</DialogTitle>
            <DialogDescription>
              {totalTasks === 0
                ? "A etapa não tem tarefas."
                : totalTasks === 1
                  ? "A tarefa desta etapa também será apagada."
                  : `As ${totalTasks} tarefas desta etapa também serão apagadas.`}{" "}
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
