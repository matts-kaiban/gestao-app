"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/m3/checkbox";
import { WeightBadge } from "@/components/m3/weight-badge";
import { useOpenTaskDetail } from "@/components/tasks/TaskDetailProvider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { useTaskMutation } from "@/lib/data/hooks";
import type { TaskPatch } from "@/lib/data/tasks";
import { formatShortDate } from "@/lib/domain/project-summary";
import type { DomainTask, Weight } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export const WEIGHT_LABELS: Record<Weight, string> = {
  1: "Leve",
  2: "Média",
  3: "Pesada",
};

type InlineInputProps = {
  label: string;
  initialValue?: string;
  placeholder?: string;
  /** Recebe o texto sem espaços nas pontas; nunca é chamado com texto vazio. */
  onSubmit: (value: string) => void;
  onClose: () => void;
  /** Depois do Enter, limpa e continua aberto (para criar vários em sequência). */
  keepOpen?: boolean;
  className?: string;
};

/**
 * Campo de edição inline: Enter salva, Esc cancela e sair do campo salva o que
 * mudou. Texto só com espaços não é salvo.
 */
export function InlineInput({
  label,
  initialValue = "",
  placeholder,
  onSubmit,
  onClose,
  keepOpen = false,
  className,
}: InlineInputProps) {
  const [value, setValue] = useState(initialValue);
  const finished = useRef(false);

  const submit = (): boolean => {
    const text = value.trim();
    if (!text || text === initialValue) return false;
    onSubmit(text);
    return true;
  };

  const close = () => {
    finished.current = true;
    onClose();
  };

  return (
    <Input
      aria-label={label}
      placeholder={placeholder}
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          const saved = submit();
          if (keepOpen && saved) setValue("");
          else close();
        }
      }}
      onBlur={() => {
        if (finished.current) return;
        submit();
        close();
      }}
      className={cn("h-10 px-3 text-body-m", className)}
    />
  );
}

type TaskRowProps = {
  task: DomainTask;
  /** Tarefas sem etapa (ou a lista filtrada/ordenada) não entram no arrastar. */
  sortable?: boolean;
  /** "Dividir com IA" (IA9); ausente = IA desligada ou tarefa que não divide. */
  onSplit?: () => void;
};

/**
 * Uma tarefa na lista do projeto (Figma "Tarefa"): arrastar, concluir, renomear
 * (tocar no título), abrir o detalhe (notas, prazo, mover), peso, prazo,
 * dividir com IA e apagar. No celular o esforço e o prazo descem para baixo
 * do título.
 */
export function TaskRow({ task, sortable = true, onSplit }: TaskRowProps) {
  const mutation = useTaskMutation();
  const openDetail = useOpenTaskDetail();
  const [editing, setEditing] = useState(false);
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
    disabled: !sortable,
  });

  // Enquanto salva, mostra o valor novo (o cache só muda depois do refetch).
  const pending =
    mutation.isPending && mutation.variables?.type === "update"
      ? mutation.variables.patch
      : {};
  const shown = { ...task, ...pickTaskFields(pending) };
  const done = shown.status === "done";
  const dueLabel = shown.dueDate
    ? formatShortDate(shown.dueDate, { currentYear: new Date().getFullYear() })
    : null;

  const update = (patch: TaskPatch, error: string) =>
    mutation.mutate(
      { type: "update", id: task.id, patch },
      { onError: () => toast.error(error) },
    );

  const due = (
    <>
      <Icon name="calendar_today" size={20} className="text-[14px]!" />
      <span className="whitespace-nowrap">{dueLabel ?? "Sem prazo"}</span>
    </>
  );

  return (
    <li
      id={`task-${task.id}`}
      tabIndex={-1}
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
      }}
      data-dragging={isDragging || undefined}
      className={cn(
        "group/task flex min-h-11 items-center gap-1 rounded-[14px] bg-white py-1 pr-2 pl-2 outline-none focus-visible:ring-2 focus-visible:ring-[#171916] sm:gap-4 sm:pr-4 sm:pl-4",
        isDragging && "relative z-10 shadow-[0_12px_30px_rgba(23,26,23,0.14)]",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1">
        {sortable ? (
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Mover tarefa ${task.title}`}
            className="flex h-8 w-4 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-[#777b74] hover:text-[#171916]"
          >
            <Icon name="drag_indicator" size={20} className="text-[16px]!" />
          </button>
        ) : (
          <span aria-hidden className="w-4 shrink-0" />
        )}
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Checkbox
            checked={done}
            aria-label={`Concluir ${task.title}`}
            className="-mx-[9px] -my-2"
            onCheckedChange={(checked) =>
              update(
                { status: checked ? "done" : "todo" },
                "Não foi possível salvar a tarefa.",
              )
            }
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1 py-1 sm:flex-row sm:items-center sm:gap-2 sm:py-0">
            {editing ? (
              <InlineInput
                label="Título da tarefa"
                initialValue={task.title}
                onSubmit={(title) =>
                  update({ title }, "Não foi possível renomear a tarefa.")
                }
                onClose={() => setEditing(false)}
                className="h-8 rounded-[10px] text-sm"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditing(true)}
                aria-label={`Renomear ${shown.title}`}
                className={cn(
                  "min-w-0 cursor-text text-left text-sm leading-[1.5] font-medium break-words",
                  done ? "text-[#777b74] line-through" : "text-[#171916]",
                )}
              >
                {shown.title}
              </button>
            )}
            {openDetail && !editing && (
              <button
                type="button"
                onClick={() => openDetail(task.id)}
                className="hidden size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#777b74] opacity-0 transition-opacity group-hover/task:opacity-100 hover:bg-[#f0f1ed] hover:text-[#171916] focus-visible:opacity-100 sm:flex"
              >
                <Icon
                  name="edit_note"
                  size={20}
                  className="text-[18px]!"
                  label={`Abrir detalhes de ${shown.title}`}
                />
              </button>
            )}
            {/* Celular: esforço e prazo abaixo do título. */}
            <div className="flex items-center gap-3 text-xs text-[#777b74] sm:hidden">
              <WeightMenu
                title={task.title}
                weight={shown.weight}
                onChange={(weight) =>
                  update({ weight }, "Não foi possível mudar o peso.")
                }
              />
              {dueLabel && (
                <span className="inline-flex items-center gap-[5px]">{due}</span>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="hidden w-[150px] shrink-0 items-center sm:flex">
        <WeightMenu
          title={task.title}
          weight={shown.weight}
          onChange={(weight) =>
            update({ weight }, "Não foi possível mudar o peso.")
          }
        />
      </div>
      <div className="hidden w-[84px] shrink-0 items-center sm:flex">
        {openDetail ? (
          <button
            type="button"
            onClick={() => openDetail(task.id)}
            aria-label={`Prazo de ${shown.title}: ${dueLabel ?? "sem prazo"}`}
            className={cn(
              "inline-flex cursor-pointer items-center gap-[5px] rounded-full text-xs text-[#777b74] hover:text-[#171916]",
              !dueLabel && "opacity-60",
            )}
          >
            {due}
          </button>
        ) : (
          <span
            className={cn(
              "inline-flex items-center gap-[5px] text-xs text-[#777b74]",
              !dueLabel && "opacity-60",
            )}
          >
            {due}
          </span>
        )}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger className="-mr-1 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#171916] hover:bg-[#f0f1ed] sm:-mx-1">
          <Icon
            name="more_vert"
            size={20}
            className="text-[18px]!"
            label={`Mais ações para ${task.title}`}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {openDetail && (
            <DropdownMenuItem onClick={() => openDetail(task.id)}>
              <Icon name="open_in_new" />
              Editar ou mover tarefa
            </DropdownMenuItem>
          )}
          {onSplit && (
            <DropdownMenuItem onClick={onSplit}>
              <Icon name="call_split" />
              Dividir com IA
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            variant="destructive"
            // mutateAsync: o aviso sai mesmo com a linha já desmontada pelo refetch.
            onClick={() =>
              mutation.mutateAsync({ type: "delete", id: task.id }).then(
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
    </li>
  );
}

/** Tag de esforço (Leve/Média/Pesada) que abre o menu para trocar o peso. */
function WeightMenu({
  title,
  weight,
  onChange,
}: {
  title: string;
  weight: Weight;
  onChange: (weight: Weight) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Peso de ${title}: ${WEIGHT_LABELS[weight]}`}
        className="shrink-0 cursor-pointer rounded-full transition-opacity hover:opacity-80"
      >
        <WeightBadge weight={weight} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={String(weight)}
          onValueChange={(value) => onChange(Number(value) as Weight)}
        >
          {([1, 2, 3] as const).map((w) => (
            <DropdownMenuRadioItem key={w} value={String(w)} closeOnClick>
              {WEIGHT_LABELS[w]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}


/** Só os campos do patch que a linha mostra. */
function pickTaskFields(patch: TaskPatch): Partial<DomainTask> {
  const fields: Partial<DomainTask> = {};
  if (patch.title !== undefined) fields.title = patch.title;
  if (patch.weight !== undefined) fields.weight = patch.weight;
  if (patch.status !== undefined) fields.status = patch.status;
  return fields;
}
