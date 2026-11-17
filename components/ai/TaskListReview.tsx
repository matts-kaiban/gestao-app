"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Checkbox } from "@/components/m3/checkbox";
import { WeightBadge } from "@/components/m3/weight-badge";
import { WEIGHT_LABELS } from "@/components/projects/TaskRow";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { aiErrorMessage, type TaskListResponse } from "@/lib/ai/client";
import {
  checkedTaskList,
  taskListReviewFrom,
  type TaskListItem,
} from "@/lib/ai/task-list-review";
import type { TaskDraft } from "@/lib/data/tasks";
import type { Weight } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

type TaskListReviewProps = {
  /** Sugestão da IA (split-task ou stage-tasks). */
  query: UseQueryResult<TaskListResponse>;
  loadingText: string;
  /** Rótulo do botão de confirmar, conforme quantas tarefas ficaram marcadas. */
  confirmLabel: (count: number) => string;
  pending: boolean;
  onConfirm: (suggestionId: string, tasks: TaskDraft[]) => void;
};

/**
 * Corpo dos diálogos "Dividir com IA" e "Sugerir tarefas com IA" (IA9):
 * carregando, erro com "Tentar de novo" ou a lista para revisar (editar,
 * desmarcar e mudar o peso). Nada é gravado antes da confirmação (IA10).
 */
export function TaskListReview({
  query,
  loadingText,
  confirmLabel,
  pending,
  onConfirm,
}: TaskListReviewProps) {
  if (query.isPending)
    return (
      <>
        <p
          role="status"
          className="flex items-center gap-2 text-body-m text-on-surface-variant"
        >
          <Icon name="progress_activity" size={20} className="animate-spin" />
          {loadingText}
        </p>
        <Footer />
      </>
    );

  if (query.isError)
    return (
      <>
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="flex gap-2 text-body-m text-error">
            <Icon name="error" size={20} />
            {aiErrorMessage(query.error)}
          </p>
          <Button
            variant="tonal"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Tentar de novo
          </Button>
        </div>
        <Footer />
      </>
    );

  const { suggestionId, result } = query.data;
  return (
    <TaskListEditor
      key={suggestionId}
      initial={taskListReviewFrom(result)}
      confirmLabel={confirmLabel}
      pending={pending}
      onConfirm={(tasks) => onConfirm(suggestionId, tasks)}
    />
  );
}

function Footer({ children }: { children?: ReactNode }) {
  return (
    <DialogFooter>
      <DialogClose render={<Button variant="text" />}>Cancelar</DialogClose>
      {children}
    </DialogFooter>
  );
}

function TaskListEditor({
  initial,
  confirmLabel,
  pending,
  onConfirm,
}: {
  initial: TaskListItem[];
  confirmLabel: (count: number) => string;
  pending: boolean;
  onConfirm: (tasks: TaskDraft[]) => void;
}) {
  const [items, setItems] = useState(initial);
  const tasks = checkedTaskList(items);
  const update = (id: string, patch: Partial<TaskListItem>) =>
    setItems((list) =>
      list.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );

  return (
    <>
      <ul aria-label="Tarefas sugeridas" className="flex flex-col">
        {items.map((item) => (
          <li key={item.id} className="flex min-h-11 items-center gap-1">
            <Checkbox
              checked={item.checked}
              aria-label={`Incluir ${item.title}`}
              onCheckedChange={(checked) => update(item.id, { checked })}
            />
            <Input
              aria-label={`Título de ${item.title}`}
              value={item.title}
              maxLength={500}
              onChange={(e) => update(item.id, { title: e.target.value })}
              className={cn(
                "h-9 min-w-0 flex-1 rounded-[8px] border-transparent bg-transparent px-2 text-[14px] text-[#171916] caret-[#171916] hover:border-transparent hover:bg-[#f0f1ed] focus-visible:border-[#e2e5de] focus-visible:bg-white focus-visible:ring-0",
                !item.checked && "text-[#777b74] line-through",
              )}
            />
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`Peso de ${item.title}: ${WEIGHT_LABELS[item.weight]}`}
                className="shrink-0 cursor-pointer rounded-full transition-opacity hover:opacity-80"
              >
                <WeightBadge weight={item.weight} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuRadioGroup
                  value={String(item.weight)}
                  onValueChange={(value) =>
                    update(item.id, { weight: Number(value) as Weight })
                  }
                >
                  {([1, 2, 3] as const).map((w) => (
                    <DropdownMenuRadioItem
                      key={w}
                      value={String(w)}
                      closeOnClick
                    >
                      {WEIGHT_LABELS[w]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>
      <p className="text-[12px] text-[#777b74]">
        Desmarque o que não fizer sentido. Nada muda até você confirmar.
      </p>
      <Footer>
        <Button
          disabled={tasks.length === 0 || pending}
          onClick={() => onConfirm(tasks)}
        >
          <Icon name="check" size={20} />
          {confirmLabel(tasks.length)}
        </Button>
      </Footer>
    </>
  );
}
