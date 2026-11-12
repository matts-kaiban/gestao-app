"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/m3/checkbox";
import { SegmentedButton } from "@/components/m3/segmented-button";
import { WeightBadge } from "@/components/m3/weight-badge";
import { KanbanFilterChips } from "@/components/tasks/KanbanFilterChips";
import { TagLabel } from "@/components/tasks/TagLabel";
import { useOpenTaskDetail } from "@/components/tasks/TaskDetailProvider";
import { useToday } from "@/components/tasks/use-today";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import {
  useCategories,
  useOpenTasks,
  useTaskMutation,
} from "@/lib/data/hooks";
import {
  filterOpenTasks,
  groupByDueDate,
  type OpenTask,
} from "@/lib/domain/all-tasks";
import { dayLabel } from "@/lib/domain/dates";

type Tab = "undated" | "upcoming";

const TABS = [
  { value: "undated", label: "Sem data" },
  { value: "upcoming", label: "Próximas" },
] as const;

/** Opções distintas (id e nome) de um campo das tarefas, por nome. */
function distinct(
  tasks: OpenTask[],
  pick: (t: OpenTask) => { id: string; name: string }[],
): { id: string; name: string }[] {
  const byId = new Map<string, string>();
  for (const task of tasks)
    for (const option of pick(task)) byId.set(option.id, option.name);
  return [...byId.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

/**
 * Todas as tarefas abertas e não recorrentes, em duas abas (sem data e
 * próximas, de hoje em diante), com filtro por projeto, categoria e etiqueta.
 */
export function AllTasksList() {
  const today = useToday();
  const query = useOpenTasks(today);
  const categories = useCategories();
  const openDetail = useOpenTaskDetail();
  const [tab, setTab] = useState<Tab>("undated");
  const [projectId, setProjectId] = useState<string | undefined>();
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [tagId, setTagId] = useState<string | undefined>();

  const tasks = query.data;
  const options = useMemo(() => {
    if (!tasks) return null;
    const categoryNames = new Map(
      (categories.data ?? []).map((c) => [c.id, c.name]),
    );
    return {
      projects: distinct(tasks, (t) =>
        t.projectId && t.projectName
          ? [{ id: t.projectId, name: t.projectName }]
          : [],
      ),
      categories: distinct(tasks, (t) =>
        t.categoryId && categoryNames.has(t.categoryId)
          ? [{ id: t.categoryId, name: categoryNames.get(t.categoryId)! }]
          : [],
      ),
      tags: distinct(tasks, (t) => t.tags),
    };
  }, [tasks, categories.data]);

  if (query.isPending) {
    return (
      <p role="status" className="text-body-l text-on-surface-variant">
        Carregando tarefas…
      </p>
    );
  }
  if (query.isError || !tasks || !options) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body-l text-on-surface">
          Não foi possível carregar as tarefas.
        </p>
        <Button variant="tonal" onClick={() => void query.refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  // Um filtro cuja opção sumiu (tarefa concluída, projeto encerrado) volta para "todos".
  const valid = (value: string | undefined, list: { id: string }[]) =>
    list.some((o) => o.id === value) ? value : undefined;
  const filters = {
    projectId: valid(projectId, options.projects),
    categoryId: valid(categoryId, options.categories),
    tagId: valid(tagId, options.tags),
  };
  const filtered = filterOpenTasks(tasks, filters);
  const undated = filtered
    .filter((t) => t.dueDate === null)
    .sort((a, b) => a.position - b.position);
  const upcoming = groupByDueDate(filtered);

  return (
    <div className="flex flex-col gap-5 rounded-[30px] border border-black/5 bg-[#fafbf8] p-6 sm:p-[26px] shadow-2xs">
      <SegmentedButton
        aria-label="Visão"
        options={[...TABS]}
        value={tab}
        onChange={setTab}
      />
      {options.projects.length > 0 && (
        <KanbanFilterChips
          label="Filtrar por projeto"
          allLabel="Todos os projetos"
          options={options.projects}
          value={filters.projectId}
          onChange={setProjectId}
        />
      )}
      {options.categories.length > 0 && (
        <KanbanFilterChips
          label="Filtrar por categoria"
          allLabel="Todas as categorias"
          options={options.categories}
          value={filters.categoryId}
          onChange={setCategoryId}
        />
      )}
      {options.tags.length > 0 && (
        <KanbanFilterChips
          label="Filtrar por etiqueta"
          allLabel="Todas as etiquetas"
          options={options.tags}
          value={filters.tagId}
          onChange={setTagId}
        />
      )}

      {tab === "undated" ? (
        undated.length === 0 ? (
          <Empty text="Nenhuma tarefa sem data." />
        ) : (
          <ul className="flex flex-col gap-2">
            {undated.map((task) => (
              <Line key={task.id} task={task} onOpen={openDetail} />
            ))}
          </ul>
        )
      ) : upcoming.length === 0 ? (
        <Empty text="Nenhuma tarefa com data daqui para a frente." />
      ) : (
        <div className="flex flex-col gap-6">
          {upcoming.map((group) => (
            <section
              key={group.date}
              className="flex flex-col gap-2.5 rounded-[22px] bg-[#f0f1ed] p-4"
            >
              <h2 className="px-1 text-sm font-semibold text-[#191c18] first-letter:uppercase">
                {dayLabel(group.date, today)}
              </h2>
              <ul className="flex flex-col gap-2">
                {group.tasks.map((task) => (
                  <Line key={task.id} task={task} onOpen={openDetail} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[22px] bg-[#f0f1ed] py-12 text-center text-[#777b74]">
      <Icon name="checklist" size={40} />
      <p className="text-sm">{text}</p>
    </div>
  );
}

function Line({
  task,
  onOpen,
}: {
  task: OpenTask;
  onOpen: ((taskId: string) => void) | null;
}) {
  const mutation = useTaskMutation();
  const content = (
    <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-sm font-medium text-[#191c18] break-words">
        {task.title}
      </span>
      {task.projectName && (
        <span className="text-xs break-words text-[#777b74]">
          {task.projectName}
        </span>
      )}
      {task.tags.length > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {task.tags.map((tag) => (
            <TagLabel key={tag.id} name={tag.name} color={tag.color} />
          ))}
        </span>
      )}
    </span>
  );
  return (
    <li className="flex min-h-14 w-full items-center gap-2 rounded-[18px] border border-black/5 bg-white px-3 py-2 shadow-2xs">
      <Checkbox
        checked={false}
        aria-label={`Concluir ${task.title}`}
        onCheckedChange={() =>
          mutation.mutate(
            { type: "update", id: task.id, patch: { status: "done" } },
            {
              onSuccess: () => toast("Tarefa concluída."),
              onError: () => toast.error("Não foi possível concluir a tarefa."),
            },
          )
        }
      />
      {onOpen ? (
        <button
          type="button"
          onClick={() => onOpen(task.id)}
          className="state-layer flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-m3-sm px-2 py-1 text-left"
        >
          {content}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3 px-2 py-1">
          {content}
        </div>
      )}
      <WeightBadge weight={task.weight} />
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
          {onOpen && (
            <DropdownMenuItem onClick={() => onOpen(task.id)}>
              <Icon name="edit" />
              Editar ou mover tarefa
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            variant="destructive"
            onClick={() =>
              mutation
                .mutateAsync({ type: "delete", id: task.id })
                .then(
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
