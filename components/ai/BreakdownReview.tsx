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
import { ptBR } from "date-fns/locale";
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
  DropdownMenuItem,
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
import type { IconName } from "@/lib/design/icons";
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
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label htmlFor={nameId} className={labelClass}>
            Nome do projeto
          </label>
          <Input
            id={nameId}
            value={state.name}
            aria-invalid={state.name.trim() === "" || undefined}
            onChange={(e) =>
              dispatch({ type: "setName", name: e.target.value })
            }
            className={fieldClass}
          />
        </div>
        <div className="flex flex-col gap-1.5 sm:w-55">
          <label htmlFor={deadlineId} className={labelClass}>
            Prazo (opcional)
          </label>
          <DateField
            id={deadlineId}
            value={state.deadline ?? ""}
            onChange={(value) =>
              dispatch({ type: "setDeadline", deadline: value || null })
            }
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ul aria-label="Resumo" className="flex flex-wrap gap-2">
          <Pill icon="account_tree">
            {plural(summary.stages, "etapa", "etapas")} · {summary.tasks} de{" "}
            {plural(summary.totalTasks, "tarefa", "tarefas")}
          </Pill>
          {summary.weeks > 0 && (
            <Pill icon="schedule">
              ~{plural(summary.weeks, "semana", "semanas")}
            </Pill>
          )}
          {state.deadline && (
            <Pill icon="calendar_today">
              Prazo:{" "}
              {format(parseISO(state.deadline), "d MMM", { locale: ptBR })}
            </Pill>
          )}
        </ul>
        <p className="text-[12px] text-[#777b74]">
          Desmarque o que não fizer sentido
        </p>
      </div>

      {summary.droppedStages.length > 0 && (
        <p role="status" className="flex gap-2 text-[13px] text-[#777b74]">
          <Icon name="info" size={20} className="text-[18px]!" />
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
          <ol
            aria-label="Etapas sugeridas"
            className="grid grid-cols-1 items-start gap-3 md:grid-cols-2"
          >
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
          className={fieldClass}
        />
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          disabled={!canCreate}
          onClick={() => onCreate(structure)}
          className={cn(actionClass, "bg-[#171916] text-white hover:bg-black")}
        >
          <Icon name="check" size={20} className="text-[18px]!" />
          <span>Criar projeto</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={requestRegenerate}
          className={cn(actionClass, secondaryActionClass)}
        >
          {regenerating ? (
            <>
              <Icon
                name="progress_activity"
                size={20}
                className="animate-spin text-[18px]!"
              />
              <span>Gerando outra versão…</span>
            </>
          ) : (
            <>
              <Icon name="auto_awesome" size={20} className="text-[18px]!" />
              <span>Pedir outra versão</span>
            </>
          )}
        </button>
        {!addingStage && (
          <button
            type="button"
            onClick={() => setAddingStage(true)}
            className={cn(actionClass, secondaryActionClass)}
          >
            <Icon name="add" size={20} className="text-[18px]!" />
            <span>Nova etapa</span>
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onConvertToTask}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-1 py-2 text-[14px] font-medium text-[#171916] hover:underline disabled:opacity-50 sm:ml-auto"
        >
          <Icon name="task_alt" size={20} className="text-[18px]!" />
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

// Visual do Figma "Gestão App" (Caixa de entrada · Etapas sugeridas). Cores fixas
// para o painel não escurecer quando o sistema está no modo escuro.
const labelClass = "text-[14px] font-medium text-[#777b74]";

/** Campo branco de 44px (sobrepõe o contorno M3 do `Input`). */
const fieldClass =
  "h-11 rounded-[14px] border-[#e2e5de] bg-white px-4 text-[14px] text-[#171916] caret-[#171916] placeholder:text-[#777b74] hover:border-[#c9cec3] focus-visible:border-[#171916] focus-visible:ring-0 aria-invalid:border-[#b42318]";

/** Texto editável que parece texto: só ganha fundo ao passar o mouse ou focar. */
const inlineTextClass =
  "h-8 min-w-0 flex-1 rounded-[8px] border-transparent bg-transparent px-1.5 text-[14px] text-[#171916] caret-[#171916] hover:border-transparent hover:bg-[#f0f1ed] focus-visible:border-[#e2e5de] focus-visible:bg-white focus-visible:ring-0";

const actionClass =
  "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full pr-4.5 pl-4 text-[14px] font-medium transition-colors disabled:cursor-default disabled:opacity-50";
const secondaryActionClass =
  "border border-[#e2e5de] bg-white text-[#171916] hover:bg-[#fafbf8]";

/** Botão redondo só com ícone (alça, menu, remover). */
const iconButtonClass =
  "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#777b74] transition-colors hover:bg-[#f0f1ed] hover:text-[#171916]";

/**
 * Prazo: o seletor nativo continua (teclado, calendário do sistema), mas com o
 * ícone de calendário do app à direita no lugar do indicador do navegador.
 */
function DateField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <Input
        id={id}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            // Sem showPicker (ou bloqueado): o navegador abre o seletor sozinho.
          }
        }}
        className={cn(
          fieldClass,
          "cursor-pointer pr-11 scheme-light",
          // Indicador nativo invisível, mas clicável, por baixo do ícone do app.
          "[&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-3 [&::-webkit-calendar-picker-indicator]:size-5 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0",
          !value && "text-[#777b74]",
        )}
      />
      <Icon
        name="calendar_today"
        size={20}
        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[18px]! text-[#171916]"
      />
    </div>
  );
}

function Pill({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <li className="inline-flex h-7.5 items-center gap-1.5 rounded-full bg-white pr-3 pl-2.5 text-[12px] font-medium text-[#171916]">
      <Icon name={icon} size={20} className="text-[15px]! text-[#171916]" />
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
        "rounded-[18px] bg-white",
        isDragging && cn("relative z-20", popoverShadow),
      )}
    >
      <section
        aria-labelledby={headingId}
        className={cn(
          "flex flex-col gap-0.5 py-2.5 pr-3 pl-2",
          // Sem tarefa marcada a etapa não será criada: aparece esmaecida.
          checked === 0 && "opacity-50",
        )}
      >
        <h3 id={headingId} className="sr-only">
          {stage.name}
        </h3>
        <div className="flex h-8.5 items-center gap-2">
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Reordenar etapa ${stage.name}`}
            className={cn(iconButtonClass, "cursor-grab touch-none")}
          >
            <Icon name="drag_indicator" size={20} className="text-[18px]!" />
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
            className={cn(inlineTextClass, "font-medium")}
          />
          {stage.estWeeks ? (
            <span className="shrink-0 text-[12px] text-[#777b74]">
              ~{stage.estWeeks} sem.
            </span>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Ações da etapa ${stage.name}`}
              className={iconButtonClass}
            >
              <Icon name="more_vert" size={20} className="text-[18px]!" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                variant="destructive"
                onClick={() =>
                  dispatch({ type: "removeStage", stageId: stage.id })
                }
              >
                <Icon name="delete" size={20} />
                Remover etapa
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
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
          <div className="pt-1 pl-6.5">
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
              className={cn(fieldClass, "h-9 rounded-[10px] px-3")}
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="ml-5 inline-flex cursor-pointer items-center gap-1.5 self-start rounded-full px-1.5 pt-1 pb-0.5 text-[14px] font-medium text-[#777b74] transition-colors hover:text-[#171916]"
          >
            <Icon name="add" size={20} className="text-[16px]!" />
            Nova tarefa
          </button>
        )}
      </section>
    </li>
  );
}

const popoverShadow =
  "shadow-[0_16px_40px_rgba(23,26,23,0.10),0_2px_6px_rgba(23,26,23,0.06)]";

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
        "flex h-9 items-center gap-2 rounded-[10px] bg-white",
        isDragging && cn("relative z-10", popoverShadow),
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Mover tarefa ${task.title}`}
        className={cn(iconButtonClass, "size-5 cursor-grab touch-none")}
      >
        <Icon name="drag_indicator" size={20} className="text-[16px]!" />
      </button>
      <Checkbox
        checked={task.checked}
        aria-label={`Incluir ${task.title}`}
        onCheckedChange={(checked) =>
          dispatch({ type: "toggleTask", taskId: task.id, checked })
        }
        className="size-6"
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
          inlineTextClass,
          "truncate",
          !task.checked && "text-[#777b74] line-through",
        )}
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Peso de ${task.title}: ${WEIGHT_LABELS[task.weight]}`}
          className="shrink-0 cursor-pointer rounded-full transition-opacity hover:opacity-80"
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
      <button
        type="button"
        onClick={() => dispatch({ type: "removeTask", taskId: task.id })}
        className={iconButtonClass}
      >
        <Icon
          name="close"
          size={20}
          className="text-[16px]!"
          label={`Remover ${task.title}`}
        />
      </button>
    </li>
  );
}
