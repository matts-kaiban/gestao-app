"use client";

import { useMemo, useState } from "react";
import { SegmentedButton } from "@/components/m3/segmented-button";
import { WeightBadge } from "@/components/m3/weight-badge";
import { KanbanFilterChips } from "@/components/tasks/KanbanFilterChips";
import { TagLabel } from "@/components/tasks/TagLabel";
import { useOpenTaskDetail } from "@/components/tasks/TaskDetailProvider";
import { useToday } from "@/components/tasks/use-today";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useCategories, useOpenTasks } from "@/lib/data/hooks";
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
    <div className="flex flex-col gap-4">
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
          <ul className="flex flex-col gap-1">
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
            <section key={group.date} className="flex flex-col gap-2">
              <h2 className="text-title-m text-on-surface-variant first-letter:uppercase">
                {dayLabel(group.date, today)}
              </h2>
              <ul className="flex flex-col gap-1">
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
    <div className="flex flex-col items-center gap-2 py-12 text-center text-on-surface-variant">
      <Icon name="checklist" size={40} />
      <p className="text-body-m">{text}</p>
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
  const content = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-body-l break-words">{task.title}</span>
        {task.projectName && (
          <span className="text-body-m break-words text-on-surface-variant">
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
      <WeightBadge weight={task.weight} />
    </>
  );
  return (
    <li>
      {onOpen ? (
        <button
          type="button"
          onClick={() => onOpen(task.id)}
          className="state-layer flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-m3-sm px-4 py-2 text-left"
        >
          {content}
        </button>
      ) : (
        <div className="flex min-h-14 w-full items-center gap-3 px-4 py-2">
          {content}
        </div>
      )}
    </li>
  );
}
