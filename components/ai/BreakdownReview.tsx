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
import { format, parseISO } from "date-fns";
import {
  useId,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
} from "react";
import { Checkbox } from "@/components/m3/checkbox";
import { WeightBadge } from "@/components/m3/weight-badge";
import {
  announcements,
  collisionDetection,
  dragData,
  screenReaderInstructions,
  type DragData,
} from "@/components/projects/dnd-config";
import { InlineInput, WEIGHT_LABELS } from "@/components/projects/TaskRow";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import {
  reviewColumns,
  reviewFromBreakdown,
  reviewIsEdited,
  reviewReducer,
  reviewSummary,
  reviewToStructure,
  type ReviewAction,
  type ReviewStage,
  type ReviewTask,
} from "@/lib/ai/review";
import type { BreakdownResult } from "@/lib/ai/schemas";
import type { StructureInput } from "@/lib/data/projects";
import { moveAcross, reorderIds, type Columns } from "@/lib/domain/reorder";
import type { Weight } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

type BreakdownReviewProps = {
  result: BreakdownResult;
  pending?: boolean;
  onCreate: (structure: StructureInput) => void;
  onConvertToTask: () => void;
  /** "Pedir outra versão": recebe a estrutura como está na tela agora. */
  onRegenerate: (previous: StructureInput) => void;
  /** Outra versão sendo gerada (a revisão atual continua na tela). */
  regenerating?: boolean;
};

/**
 * Revisão da quebra (IA6): tudo editável antes de criar. Nada é gravado até
 * "Criar projeto" (IA10). Tarefas desmarcadas ficam de fora, e etapas sem
 * nenhuma tarefa marcada não são criadas. "Pedir outra versão" manda a
 * estrutura atual para a IA fazer diferente; com edições, pede confirmação.
 */
export function BreakdownReview({
  result,
  pending = false,
  onCreate,
  onConvertToTask,
  onRegenerate,
  regenerating = false,
}: BreakdownReviewProps) {
  const [state, dispatch] = useReducer(reviewReducer, result, (r) =>
    reviewFromBreakdown(r),
  );
  const [dragColumns, setDragColumns] = useState<Columns | null>(null);
  const [addingStage, setAddingStage] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const nameId = useId();
  const deadlineId = useId();

  const summary = reviewSummary(state);
  const structure = reviewToStructure(state);
  const busy = pending || regenerating;
  const canCreate = structure.name !== "" && summary.tasks > 0 && !busy;

  const requestRegenerate = () => {
    if (reviewIsEdited(state, result)) setConfirmRegenerate(true);
    else onRegenerate(structure);
  };
  const columns = dragColumns ?? reviewColumns(state);
  const tasksById = new Map(
    state.stages.flatMap((s) => s.tasks.map((t) => [t.id, t] as const)),
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const onDragStart = ({ active }: DragStartEvent) => {
    if (dragData(active)?.type === "task") setDragColumns(reviewColumns(state));
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (dragData(active)?.type !== "task" || !over) return;
    const translated = active.rect.current.translated;
    const below =
      translated !== null &&
      translated.top > over.rect.top + over.rect.height / 2;
    setDragColumns((cols) =>
      moveAcross(
        cols ?? reviewColumns(state),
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
      if (overId && overId !== activeId)
        dispatch({ type: "moveStage", activeId, overId });
      return;
    }
    const cols = dragColumns ?? reviewColumns(state);
    setDragColumns(null);
    if (type !== "task" || !overId) return;
    const to = Object.keys(cols).find((key) => cols[key].includes(activeId));
    if (!to) return;
    const ids =
      overId !== to && cols[to].includes(overId)
        ? reorderIds(cols[to], activeId, overId)
        : cols[to];
    dispatch({ type: "setColumns", columns: { ...cols, [to]: ids } });
  };

  return (
    <section aria-label="Revisar sugestão" className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={nameId} className="text-[11px] font-medium text-[#777b74]">
            Nome do projeto
          </label>
          <Input
            id={nameId}
            value={state.name}
            aria-invalid={state.name.trim() === "" || undefined}
            onChange={(e) =>
              dispatch({ type: "setName", name: e.target.value })
            }
            className="h-10 rounded-[12px] border-black/5 bg-white px-3.5 text-xs text-[#191c18]"
          />
        </div>
        <div className="flex flex-col gap-1 sm:w-48">
          <label htmlFor={deadlineId} className="text-[11px] font-medium text-[#777b74]">
            Prazo (opcional)
          </label>
          <Input
            id={deadlineId}
            type="date"
            value={state.deadline ?? ""}
            onChange={(e) =>
              dispatch({
                type: "setDeadline",
                deadline: e.target.value || null,
              })
            }
            className="h-10 rounded-[12px] border-black/5 bg-white px-3.5 text-xs text-[#191c18]"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ul aria-label="Resumo" className="flex flex-wrap gap-2">
          <Pill>
            <Icon name="call_split" size={20} className="mr-1 text-[#777b74]" />
            {plural(summary.stages, "etapa", "etapas")} ·{" "}
            {plural(summary.tasks, "tarefa", "tarefas")}
          </Pill>
          {summary.weeks > 0 && (
            <Pill>
              <Icon name="schedule" size={20} className="mr-1 text-[#777b74]" />
              ~{plural(summary.weeks, "semana", "semanas")}
            </Pill>
          )}
          {state.deadline && (
            <Pill>
              <Icon name="today" size={20} className="mr-1 text-[#777b74]" />
              Prazo: {format(parseISO(state.deadline), "dd/MM")}
            </Pill>
          )}
        </ul>
        <p className="text-[11px] text-[#777b74]">
          Desmarque o que não fizer sentido
        </p>
      </div>

      {summary.droppedStages.length > 0 && (
        <p
          role="status"
          className="flex gap-2 text-body-m text-on-surface-variant"
        >
          <Icon name="info" size={20} />
          {summary.droppedStages.length === 1
            ? `A etapa “${summary.droppedStages[0]}” ficou sem tarefas marcadas e não será criada.`
            : `As etapas ${summary.droppedStages.map((n) => `“${n}”`).join(", ")} ficaram sem tarefas marcadas e não serão criadas.`}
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
          items={state.stages.map((s) => s.id)}
          strategy={verticalListSortingStrategy}
        >
          <ol aria-label="Etapas sugeridas" className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {state.stages.map((stage) => (
              <StageEditor
                key={stage.id}
                stage={stage}
                tasks={(columns[stage.id] ?? []).flatMap(
                  (id) => tasksById.get(id) ?? [],
                )}
                dispatch={dispatch}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      {addingStage && (
        <InlineInput
          label="Nome da nova etapa"
          placeholder="Nome da etapa"
          onSubmit={(name) =>
            dispatch({ type: "addStage", id: crypto.randomUUID(), name })
          }
          onClose={() => setAddingStage(false)}
        />
      )}

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          disabled={!canCreate}
          onClick={() => onCreate(structure)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#191c18] px-4.5 py-2.5 text-xs font-medium text-white shadow-xs hover:bg-black transition-colors cursor-pointer disabled:opacity-50"
        >
          <Icon name="check" size={20} className="text-white" />
          <span>Criar projeto</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={requestRegenerate}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-medium text-[#191c18] shadow-2xs border border-black/5 hover:bg-white/80 transition-colors cursor-pointer disabled:opacity-50"
        >
          {regenerating ? (
            <>
              <Icon
                name="progress_activity"
                size={20}
                className="animate-spin"
              />
              <span>Gerando outra versão…</span>
            </>
          ) : (
            <>
              <Icon name="auto_awesome" size={20} />
              <span>Pedir outra versão</span>
            </>
          )}
        </button>
        {!addingStage && (
          <button
            type="button"
            onClick={() => setAddingStage(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-medium text-[#191c18] shadow-2xs border border-black/5 hover:bg-white/80 transition-colors cursor-pointer"
          >
            <Icon name="add" size={20} />
            <span>Nova etapa</span>
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onConvertToTask}
          className="sm:ml-auto inline-flex items-center gap-1.5 text-xs font-medium text-[#191c18] hover:underline cursor-pointer disabled:opacity-50"
        >
          <Icon name="check_circle" size={20} />
          <span>Na verdade é só uma tarefa</span>
        </button>
      </div>

      <Dialog open={confirmRegenerate} onOpenChange={setConfirmRegenerate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pedir outra versão?</DialogTitle>
            <DialogDescription>
              Suas edições serão substituídas pela nova versão da IA.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="text" />}>
              Cancelar
            </DialogClose>
            <Button
              variant="text"
              onClick={() => {
                setConfirmRegenerate(false);
                onRegenerate(structure);
              }}
            >
              Pedir outra versão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <li className="inline-flex h-7 items-center rounded-full bg-white px-3 text-[11px] font-medium text-[#191c18] shadow-2xs border border-black/5">
      {children}
    </li>
  );
}

type StageEditorProps = {
  stage: ReviewStage;
  tasks: ReviewTask[];
  dispatch: Dispatch<ReviewAction>;
};

function StageEditor({ stage, tasks, dispatch }: StageEditorProps) {
  const headingId = useId();
  const [adding, setAdding] = useState(false);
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
  const checked = tasks.filter((t) => t.checked).length;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-dragging={isDragging || undefined}
      className={cn(
        "rounded-[18px] border border-black/5 bg-white shadow-2xs",
        isDragging && "relative z-20 shadow-elevation-3",
      )}
    >
      <section
        aria-labelledby={headingId}
        className={cn(
          "flex flex-col gap-1 p-2 pb-3",
          // Sem tarefa marcada a etapa não será criada: aparece esmaecida.
          checked === 0 && "opacity-(--md-sys-state-disabled-content-opacity)",
        )}
      >
        <h3 id={headingId} className="sr-only">
          {stage.name}
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Reordenar etapa ${stage.name}`}
            className="state-layer flex size-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-m3-full text-on-surface-variant"
          >
            <Icon name="drag_indicator" size={20} />
          </button>
          <Input
            aria-label={`Nome da etapa ${stage.name}`}
            value={stage.name}
            onChange={(e) =>
              dispatch({
                type: "renameStage",
                stageId: stage.id,
                name: e.target.value,
              })
            }
            className="h-10 min-w-0 flex-1 border-transparent px-2 text-title-m"
          />
          {stage.estWeeks ? (
            <span className="shrink-0 text-label-m text-on-surface-variant">
              ~{stage.estWeeks} sem.
            </span>
          ) : null}
          <Button
            variant="text"
            size="icon"
            className="text-on-surface-variant"
            onClick={() => dispatch({ type: "removeStage", stageId: stage.id })}
          >
            <Icon name="delete" label={`Remover etapa ${stage.name}`} />
          </Button>
        </div>

        <SortableContext
          items={tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul
            aria-label={`Tarefas de ${stage.name}`}
            className="flex min-h-2 flex-col"
          >
            {tasks.map((task) => (
              <TaskEditor key={task.id} task={task} dispatch={dispatch} />
            ))}
          </ul>
        </SortableContext>

        {adding ? (
          <div className="pl-10">
            <InlineInput
              label="Título da nova tarefa"
              placeholder="Nova tarefa (Enter para adicionar)"
              keepOpen
              onSubmit={(title) =>
                dispatch({
                  type: "addTask",
                  stageId: stage.id,
                  id: crypto.randomUUID(),
                  title,
                })
              }
              onClose={() => setAdding(false)}
            />
          </div>
        ) : (
          <Button
            variant="text"
            className="ml-8 self-start"
            onClick={() => setAdding(true)}
          >
            <Icon name="add" size={20} />
            Nova tarefa
          </Button>
        )}
      </section>
    </li>
  );
}

type TaskEditorProps = { task: ReviewTask; dispatch: Dispatch<ReviewAction> };

function TaskEditor({ task, dispatch }: TaskEditorProps) {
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
    data: { type: "task", label: `tarefa ${task.title}` } satisfies DragData,
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-dragging={isDragging || undefined}
      className={cn(
        "flex min-h-12 items-center gap-1 rounded-m3-sm bg-surface pr-1",
        isDragging && "relative z-10 shadow-elevation-2",
      )}
    >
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
      <Checkbox
        checked={task.checked}
        aria-label={`Incluir ${task.title}`}
        onCheckedChange={(checked) =>
          dispatch({ type: "toggleTask", taskId: task.id, checked })
        }
      />
      <Input
        aria-label={`Título de ${task.title}`}
        value={task.title}
        onChange={(e) =>
          dispatch({
            type: "renameTask",
            taskId: task.id,
            title: e.target.value,
          })
        }
        className={cn(
          "h-10 min-w-0 flex-1 border-transparent px-2 text-body-l",
          !task.checked && "text-on-surface-variant line-through",
        )}
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Peso de ${task.title}: ${WEIGHT_LABELS[task.weight]}`}
          className="state-layer shrink-0 cursor-pointer rounded-m3-sm"
        >
          <WeightBadge weight={task.weight} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup
            value={String(task.weight)}
            onValueChange={(value) =>
              dispatch({
                type: "setWeight",
                taskId: task.id,
                weight: Number(value) as Weight,
              })
            }
          >
            {([1, 2, 3] as const).map((w) => (
              <DropdownMenuRadioItem key={w} value={String(w)} closeOnClick>
                {WEIGHT_LABELS[w]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="text"
        size="icon"
        className="text-on-surface-variant"
        onClick={() => dispatch({ type: "removeTask", taskId: task.id })}
      >
        <Icon name="close" label={`Remover ${task.title}`} />
      </Button>
    </li>
  );
}
