"use client";

import { formatInTimeZone } from "date-fns-tz";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import {
  useCompletedToday,
  usePreferences,
  useStartSession,
  useTaskMutation,
  useTodayData,
  useTodayMutation,
} from "@/lib/data/hooks";
import { APP_TIME_ZONE, shortDate } from "@/lib/domain/dates";
import { weekProgress } from "@/lib/domain/recurrence";
import { buildToday, type TodayItem } from "@/lib/domain/today";
import type { DomainTask } from "@/lib/domain/types";

/** Hoje: atrasadas, de hoje, recorrentes, "Avançar em X" por projeto ativo e "Concluído hoje". */
export function TodayList() {
  const router = useRouter();
  const today = useToday();
  const query = useTodayData(today);
  const { data: completedToday = [] } = useCompletedToday(today);
  const { data: preferences } = usePreferences();
  const mutation = useTodayMutation();
  const taskMutation = useTaskMutation();
  const startSession = useStartSession();
  const openDetail = useOpenTaskDetail();

  const maxProjectsPerDay = preferences?.projectsPerDay ?? 4;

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

  if (query.isError) {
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

  if (!view) {
    return <div className="flex-1 min-w-0 w-full" />;
  }

  const { items, projectNames, completions, nextTasks } = view;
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
  const projects = items
    .filter(
      (i): i is Extract<TodayItem, { kind: "project" }> => i.kind === "project",
    )
    .slice(0, maxProjectsPerDay);

  const complete = (task: DomainTask) =>
    mutation.mutate({ type: "complete", task });

  const undoComplete = (task: DomainTask) =>
    mutation.mutate({ type: "undo-complete", task });

  const taskRow = (task: DomainTask, meta: string[]) => (
    <TaskLine
      key={task.id}
      task={task}
      meta={meta}
      onComplete={() => complete(task)}
      onOpen={openDetail ? () => openDetail(task.id) : undefined}
      onDelete={() =>
        taskMutation.mutate({ type: "delete", id: task.id })
      }
    />
  );

  const projectOf = (task: DomainTask) =>
    task.projectId ? (projectNames.get(task.projectId) ?? null) : null;

  const isEmpty =
    overdue.length === 0 &&
    dueToday.length === 0 &&
    recurring.length === 0 &&
    projects.length === 0 &&
    completedToday.length === 0;

  return (
    <div className="flex-1 min-w-0 w-full flex flex-col gap-6">
      {isEmpty && (
        <section className="rounded-[30px] border border-black/5 bg-[#fafbf8] p-8 shadow-2xs flex flex-col items-center justify-center gap-2 text-center">
          <Icon name="check_circle" size={40} className="text-[#35815a]" />
          <h2 className="text-base font-semibold text-[#191c18]">
            Tudo em dia por hoje
          </h2>
          <p className="text-xs text-[#777b74] max-w-md">
            Você não tem tarefas pendentes para hoje nem projetos aguardando o
            próximo passo.
          </p>
        </section>
      )}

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
        <Section
          title="Avançar nos projetos"
          subtitle="Um próximo passo por projeto. Se não for dar hoje, use “Hoje não”."
          headerAction={
            <button
              type="button"
              onClick={() => router.push("/projetos")}
              className="inline-flex items-center gap-2 rounded-full border border-black/5 bg-white px-4 py-2 text-xs font-medium text-[#191c18] shadow-2xs hover:bg-[#f0f1ed] transition-colors cursor-pointer"
            >
              <Icon name="checklist" size={20} />
              <span>Planejar o dia</span>
            </button>
          }
        >
          {projects.map((item, idx) => (
            <ProjectLine
              key={item.projectId}
              name={item.name}
              projectId={item.projectId}
              next={nextTasks[item.projectId] ?? null}
              primary={idx === 0}
              onStart={() => {
                startSession.mutate(item.projectId);
                router.push(`/projetos/${item.projectId}`);
              }}
              onHide={() =>
                mutation.mutate({ type: "hide", projectId: item.projectId })
              }
            />
          ))}
        </Section>
      )}

      {completedToday.length > 0 && (
        <section className="rounded-[30px] border border-black/5 bg-[#fafbf8] p-6 sm:p-[26px] shadow-2xs flex flex-col gap-4">
          <h2 className="text-[20px] font-medium tracking-tight text-[#191c18]">
            Concluído hoje
          </h2>

          <ul className="flex flex-col gap-2.5">
            {completedToday.map((done) => {
              const projName = projectOf(done);
              const timeStr = done.completedAt
                ? formatInTimeZone(
                    new Date(done.completedAt),
                    APP_TIME_ZONE,
                    "HH:mm",
                  )
                : "";
              return (
                <li
                  key={done.id}
                  className="flex items-center justify-between gap-4 rounded-[16px] bg-white px-4 py-3 text-xs shadow-2xs border border-black/[0.03]"
                >
                  <button
                    type="button"
                    onClick={() => undoComplete(done)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    title="Desfazer conclusão"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e6f4ea] text-[#35815a]">
                      <Icon name="check" size={20} />
                    </span>
                    <span className="truncate line-through text-[#777b74]">
                      {done.title}
                    </span>
                  </button>

                  <div className="flex items-center gap-3 shrink-0 text-[11px] text-[#777b74]">
                    {projName && <span>{projName}</span>}
                    {timeStr && <span>{timeStr}</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function Section({
  title,
  subtitle,
  headerAction,
  children,
}: {
  title: string;
  subtitle?: string;
  headerAction?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[30px] border border-black/5 bg-[#fafbf8] p-6 sm:p-[26px] shadow-2xs flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[20px] font-medium tracking-tight text-[#191c18]">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-[#777b74]">{subtitle}</p>}
        </div>
        {headerAction}
      </div>
      <ul className="flex flex-col gap-2.5">{children}</ul>
    </section>
  );
}

function TaskLine({
  task,
  meta,
  onComplete,
  onOpen,
  onDelete,
}: {
  task: DomainTask;
  meta: string[];
  onComplete: () => void;
  onOpen?: () => void;
  onDelete?: () => void;
}) {
  const text = (
    <>
      <span className="block text-sm font-medium text-[#191c18] break-words">
        {task.title}
      </span>
      {meta.length > 0 && (
        <span className="block text-xs break-words text-[#777b74]">
          {meta.join(" · ")}
        </span>
      )}
    </>
  );
  return (
    <li className="flex min-h-14 items-center gap-2 rounded-[18px] border border-black/5 bg-white px-3 py-2 shadow-2xs">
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
      {(onOpen || onDelete) && (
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
              <DropdownMenuItem onClick={onOpen}>
                <Icon name="edit" />
                Editar ou mover tarefa
              </DropdownMenuItem>
            )}
            {onDelete && (
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <Icon name="delete" />
                Apagar tarefa
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

function ProjectLine({
  name,
  projectId,
  next,
  primary,
  onStart,
  onHide,
}: {
  name: string;
  projectId: string;
  next: DomainTask | null;
  primary?: boolean;
  onStart: () => void;
  onHide: () => void;
}) {
  return (
    <li className="flex flex-wrap min-h-14 items-center justify-between gap-3 rounded-[20px] border border-black/5 bg-white p-4 shadow-2xs">
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f0f1ed] text-[#191c18]">
          <Icon name="folder" size={20} />
        </span>
        <Link
          href={`/projetos/${projectId}`}
          className="state-layer flex min-w-0 flex-1 flex-col rounded-m3-sm py-0.5"
        >
          <span className="text-xs sm:text-[13px] text-[#777b74] break-words">
            Avançar em{" "}
            <strong className="font-semibold text-[#191c18]">{name}</strong>
          </span>
          <span className="inline-flex items-center gap-1 truncate text-xs text-[#777b74]">
            <Icon
              name="subdirectory_arrow_right"
              size={20}
              className="text-[#777b74] shrink-0"
            />
            <span className="truncate">
              {next ? next.title : "Nenhuma próxima tarefa definida"}
            </span>
          </span>
        </Link>
      </div>

      <div className="flex items-center gap-2.5 ml-auto">
        {next && <WeightBadge weight={next.weight} />}
        {next?.dueDate && (
          <span className="inline-flex items-center gap-1 text-xs text-[#777b74]">
            <Icon name="today" size={20} />
            <span>{shortDate(next.dueDate).replace(".", "")}</span>
          </span>
        )}

        {next ? (
          <button
            type="button"
            onClick={onStart}
            className={
              primary
                ? "inline-flex items-center gap-1.5 rounded-full bg-[#191c18] px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-black transition-colors cursor-pointer"
                : "inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-4 py-2 text-xs font-medium text-[#191c18] hover:bg-[#f0f1ed] transition-colors cursor-pointer"
            }
          >
            <Icon
              name="play_arrow"
              size={20}
              className={primary ? "text-white" : "text-[#191c18]"}
            />
            <span>Começar</span>
          </button>
        ) : (
          <Link
            href={`/projetos/${projectId}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-4 py-2 text-xs font-medium text-[#191c18] hover:bg-[#f0f1ed] transition-colors"
          >
            <Icon name="add" size={20} />
            <span>Definir tarefa</span>
          </Link>
        )}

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
      </div>
    </li>
  );
}
