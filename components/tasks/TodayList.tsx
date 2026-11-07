"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { Checkbox } from "@/components/m3/checkbox";
import { WeightBadge } from "@/components/m3/weight-badge";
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
import { useTodayData, useTodayMutation } from "@/lib/data/hooks";
import { shortDate } from "@/lib/domain/dates";
import { weekProgress } from "@/lib/domain/recurrence";
import { buildToday, type TodayItem } from "@/lib/domain/today";
import type { DomainTask } from "@/lib/domain/types";

/** Hoje: atrasadas, de hoje, recorrentes e uma linha "Avançar em X" por projeto ativo. */
export function TodayList() {
  const today = useToday();
  const query = useTodayData(today);
  const mutation = useTodayMutation();
  const openDetail = useOpenTaskDetail();

  const view = useMemo(() => {
    if (!query.data) return null;
    const { input } = query.data;
    const items = buildToday({ ...input, today });
    return {
      items,
      projectNames: new Map(input.projects.map((p) => [p.id, p.name])),
      completions: input.completions,
      nextTasks: query.data.nextTasks,
    };
  }, [query.data, today]);

  if (query.isPending) {
    return (
      <p role="status" className="text-body-l text-on-surface-variant">
        Carregando o dia…
      </p>
    );
  }
  if (query.isError || !view) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body-l text-on-surface">
          Não foi possível carregar o Hoje.
        </p>
        <Button variant="tonal" onClick={() => void query.refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  const { items, projectNames, completions, nextTasks } = view;
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-center text-on-surface-variant">
        <Icon name="check_circle" size={40} />
        <p className="text-title-m text-on-surface">Nada para hoje</p>
        <p className="text-body-m">
          Sem tarefas atrasadas, de hoje ou recorrentes. Aproveite o dia.
        </p>
      </div>
    );
  }

  const overdue = items.filter(
    (i): i is Extract<TodayItem, { kind: "task" }> =>
      i.kind === "task" && i.overdue,
  );
  const dueToday = items.filter(
    (i): i is Extract<TodayItem, { kind: "task" }> =>
      i.kind === "task" && !i.overdue,
  );
  const recurring = items.filter(
    (i): i is Extract<TodayItem, { kind: "recurring" }> =>
      i.kind === "recurring",
  );
  const projects = items.filter(
    (i): i is Extract<TodayItem, { kind: "project" }> => i.kind === "project",
  );

  const complete = (task: DomainTask) =>
    mutation.mutate({ type: "complete", task });

  const taskRow = (task: DomainTask, meta: string[]) => (
    <TaskLine
      key={task.id}
      task={task}
      meta={meta}
      onComplete={() => complete(task)}
      onOpen={openDetail ? () => openDetail(task.id) : undefined}
    />
  );
  const projectOf = (task: DomainTask) =>
    task.projectId ? (projectNames.get(task.projectId) ?? null) : null;

  return (
    <div className="flex flex-col gap-8">
      {overdue.length > 0 && (
        <Section title="Atrasadas">
          {overdue.map(({ task }) =>
            taskRow(
              task,
              [
                projectOf(task),
                task.dueDate ? `Venceu em ${shortDate(task.dueDate)}` : null,
              ].filter((m): m is string => m !== null),
            ),
          )}
        </Section>
      )}
      {dueToday.length > 0 && (
        <Section title="Hoje">
          {dueToday.map(({ task }) =>
            taskRow(
              task,
              [projectOf(task)].filter((m): m is string => m !== null),
            ),
          )}
        </Section>
      )}
      {recurring.length > 0 && (
        <Section title="Recorrentes">
          {recurring.map(({ task }) => {
            const progress = weekProgress(task, completions, today);
            return taskRow(
              task,
              [
                projectOf(task),
                progress
                  ? `${progress.done} de ${progress.times} nesta semana`
                  : null,
              ].filter((m): m is string => m !== null),
            );
          })}
        </Section>
      )}
      {projects.length > 0 && (
        <Section title="Avançar nos projetos">
          {projects.map((item) => (
            <ProjectLine
              key={item.projectId}
              name={item.name}
              projectId={item.projectId}
              next={nextTasks[item.projectId] ?? null}
              onHide={() =>
                mutation.mutate({ type: "hide", projectId: item.projectId })
              }
            />
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-title-m text-on-surface-variant">{title}</h2>
      <ul className="flex flex-col gap-1">{children}</ul>
    </section>
  );
}

function TaskLine({
  task,
  meta,
  onComplete,
  onOpen,
}: {
  task: DomainTask;
  meta: string[];
  onComplete: () => void;
  onOpen?: () => void;
}) {
  const text = (
    <>
      <span className="block text-body-l break-words">{task.title}</span>
      {meta.length > 0 && (
        <span className="block text-body-m break-words text-on-surface-variant">
          {meta.join(" · ")}
        </span>
      )}
    </>
  );
  return (
    <li className="flex min-h-14 items-center gap-1 rounded-m3-sm bg-surface pr-2">
      <Checkbox
        checked={false}
        aria-label={`Concluir ${task.title}`}
        onCheckedChange={onComplete}
      />
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className="state-layer min-w-0 flex-1 cursor-pointer rounded-m3-sm px-1 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {text}
        </button>
      ) : (
        <div className="min-w-0 flex-1 py-2">{text}</div>
      )}
      <WeightBadge weight={task.weight} />
    </li>
  );
}

function ProjectLine({
  name,
  projectId,
  next,
  onHide,
}: {
  name: string;
  projectId: string;
  next: DomainTask | null;
  onHide: () => void;
}) {
  return (
    <li className="flex min-h-14 items-center gap-1 rounded-m3-sm bg-surface-container-low pr-1">
      <Link
        href={`/projetos/${projectId}`}
        className="state-layer flex min-w-0 flex-1 flex-col rounded-m3-sm px-4 py-2"
      >
        <span className="text-body-l break-words">Avançar em {name}</span>
        {next && (
          <span className="truncate text-body-m text-on-surface-variant">
            {next.title}
          </span>
        )}
      </Link>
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
          <Icon name="more_vert" label={`Mais ações para ${name}`} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onHide}>Hoje não</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
