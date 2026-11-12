"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/m3/checkbox";
import { WeightBadge } from "@/components/m3/weight-badge";
import { useOpenTaskDetail } from "@/components/tasks/TaskDetailProvider";
import { Button } from "@/components/ui/button";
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
  /** Tarefas sem etapa não entram no arrastar. */
  sortable?: boolean;
  /** "Dividir com IA" (IA9); ausente = IA desligada ou tarefa que não divide. */
  onSplit?: () => void;
};

/**
 * Uma tarefa na lista do projeto: concluir, renomear (tocar no título), abrir
 * o detalhe, peso, dividir com IA, apagar e arrastar.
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

  const update = (patch: TaskPatch, error: string) =>
    mutation.mutate(
      { type: "update", id: task.id, patch },
      { onError: () => toast.error(error) },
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
        "flex min-h-12 items-center gap-1 rounded-[16px] border border-black/[0.04] bg-white pr-1.5 shadow-2xs outline-none focus-visible:ring-2 focus-visible:ring-primary",
        isDragging && "relative z-10 shadow-elevation-2",
      )}
    >
      {sortable ? (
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
      ) : (
        <span className="size-10 shrink-0" />
      )}
      <Checkbox
        checked={done}
        aria-label={`Concluir ${task.title}`}
        onCheckedChange={(checked) =>
          update(
            { status: checked ? "done" : "todo" },
            "Não foi possível salvar a tarefa.",
          )
        }
      />
      <div className="min-w-0 flex-1">
        {editing ? (
          <InlineInput
            label="Título da tarefa"
            initialValue={task.title}
            onSubmit={(title) =>
              update({ title }, "Não foi possível renomear a tarefa.")
            }
            onClose={() => setEditing(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label={`Renomear ${shown.title}`}
            className={cn(
              "w-full cursor-text rounded-m3-xs px-1 py-2 text-left text-body-l break-words",
              done && "text-on-surface-variant line-through",
            )}
          >
            {shown.title}
          </button>
        )}
      </div>
      {openDetail && (
        <Button
          variant="text"
          size="icon"
          className="text-on-surface-variant"
          onClick={() => openDetail(task.id)}
        >
          <Icon name="edit_note" label={`Abrir detalhes de ${shown.title}`} />
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Peso de ${task.title}: ${WEIGHT_LABELS[shown.weight]}`}
          className="state-layer shrink-0 cursor-pointer rounded-m3-sm"
        >
          <WeightBadge weight={shown.weight} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup
            value={String(shown.weight)}
            onValueChange={(value) =>
              update(
                { weight: Number(value) as Weight },
                "Não foi possível mudar o peso.",
              )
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
          <Icon name="more_vert" label={`Mais ações para ${task.title}`} />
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

/** Só os campos do patch que a linha mostra. */
function pickTaskFields(patch: TaskPatch): Partial<DomainTask> {
  const fields: Partial<DomainTask> = {};
  if (patch.title !== undefined) fields.title = patch.title;
  if (patch.weight !== undefined) fields.weight = patch.weight;
  if (patch.status !== undefined) fields.status = patch.status;
  return fields;
}
