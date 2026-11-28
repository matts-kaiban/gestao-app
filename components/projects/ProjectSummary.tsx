"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { useCategories } from "@/lib/data/hooks";
import type { ProjectRow } from "@/lib/data/mappers";
import type { IconName } from "@/lib/design/icons";
import { projectProgress } from "@/lib/domain/progress";
import {
  formatShortDate,
  formatWeeks,
  progressSegments,
  remainingWeeks,
  stageState,
} from "@/lib/domain/project-summary";
import type { DomainStage, DomainTask } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

/** Cores de Feito / Fazendo / A fazer do visual novo (barra, legenda e etapas). */
export const STATUS_DOT = {
  done: "bg-[#a5ed52]",
  doing: "bg-[#54bfed]",
  todo: "bg-[#ffd238]",
} as const;

/** Legenda "● Feito ● Fazendo ● A fazer" (sem números). */
export function StatusLegend({ className }: { className?: string }) {
  return (
    <ul
      aria-label="Legenda"
      className={cn(
        "flex flex-wrap items-center gap-[18px] text-xs text-[#777b74]",
        className,
      )}
    >
      {(
        [
          ["done", "Feito"],
          ["doing", "Fazendo"],
          ["todo", "A fazer"],
        ] as const
      ).map(([key, label]) => (
        <li key={key} className="flex items-center gap-1.5">
          <span aria-hidden className={cn("size-2 rounded-full", STATUS_DOT[key])} />
          {label}
        </li>
      ))}
    </ul>
  );
}

type SummaryCardProps = {
  title: string;
  /** Texto cinza ao lado do título ("8 de 13 tarefas", "0 notas"…). */
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
};

/** Card da coluna da esquerda (Figma: #fafbf8, raio 30, padding 26, título Inter 20). */
export function SummaryCard({ title, meta, children, className }: SummaryCardProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex flex-col gap-[18px] rounded-[30px] bg-[#fafbf8] p-[26px]",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2
          id={titleId}
          className="font-title text-xl leading-[1.3] font-normal text-[#171916]"
        >
          {title}
        </h2>
        {meta !== undefined && (
          <span className="text-xs leading-[1.5] text-[#777b74]">{meta}</span>
        )}
      </div>
      {children}
    </section>
  );
}

/** Botão pílula cinza com ícone (Figma "Nova nota", "Adicionar link", "Nova etapa"). */
export function PillButton({
  icon = "add",
  children,
  className,
  ...props
}: ComponentProps<"button"> & { icon?: IconName }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "flex h-11 shrink-0 cursor-pointer items-center gap-2 self-start rounded-full bg-[#f0f1ed] px-[18px] text-sm font-medium whitespace-nowrap text-[#171916] transition-colors hover:bg-[#e2e5de] disabled:cursor-default disabled:opacity-60",
        className,
      )}
    >
      <Icon name={icon} size={20} className="text-[18px]!" />
      {children}
    </button>
  );
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm leading-[1.5]">
      <dt className="text-[#777b74]">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-[#171916]">{children}</dd>
    </div>
  );
}

type ProjectProgressCardProps = {
  project: ProjectRow;
  stages: DomainStage[];
  tasks: DomainTask[];
};

/**
 * Card "Progresso": percentual ponderado, barra Feito/Fazendo/A fazer (pelo
 * peso das tarefas), prazo do projeto, etapas e esforço restante (semanas
 * estimadas das etapas abertas; a linha some sem estimativa).
 */
export function ProjectProgressCard({
  project,
  stages,
  tasks,
}: ProjectProgressCardProps) {
  const { data: categories } = useCategories();
  const category = categories?.find((c) => c.id === project.category_id);
  const finite = tasks.filter((t) => t.recurrence === null);
  const done = finite.filter((t) => t.status === "done").length;
  const progress = projectProgress(tasks);
  const segments = progressSegments(tasks);
  const totalWeight = segments.done + segments.doing + segments.todo;
  const doneStages = stages.filter(
    (s) => stageState(s.id, tasks) === "done",
  ).length;
  const weeks = remainingWeeks(stages, tasks);

  return (
    <SummaryCard
      title="Progresso"
      meta={`${done} de ${finite.length} ${finite.length === 1 ? "tarefa" : "tarefas"}`}
    >
      <div className="flex flex-col gap-3.5">
        <p className="flex items-baseline gap-2.5">
          <span
            data-testid="project-progress"
            className="font-title text-[48px] leading-[1.2] tracking-[-0.04em] text-[#171916]"
          >
            {progress}%
          </span>
          <span className="text-sm text-[#777b74]">concluído</span>
        </p>

        <div
          role="img"
          aria-label={`Feito ${segments.done}, fazendo ${segments.doing} e a fazer ${segments.todo}, pelo peso das tarefas`}
          className="flex h-1.5 w-full gap-0 overflow-hidden rounded-full bg-[#f0f1ed]"
        >
          {totalWeight > 0 &&
            (["done", "doing", "todo"] as const).map((key) =>
              segments[key] > 0 ? (
                <span
                  key={key}
                  className={cn("h-full rounded-full", STATUS_DOT[key])}
                  style={{ width: `${(segments[key] / totalWeight) * 100}%` }}
                />
              ) : null,
            )}
        </div>

        <StatusLegend className="justify-end" />

        <hr className="h-px border-0 bg-[#f0f1ed]" />

        <dl className="flex flex-col gap-3.5">
          <InfoRow label="Prazo">
            {project.deadline ? (
              <span className="inline-flex items-center gap-[5px] text-xs font-normal text-[#777b74]">
                <Icon
                  name="calendar_today"
                  size={20}
                  className="text-[14px]!"
                />
                {formatShortDate(project.deadline, { withYear: true })}
              </span>
            ) : (
              <span className="text-xs font-normal text-[#777b74]">
                Sem prazo
              </span>
            )}
          </InfoRow>
          <InfoRow label="Etapas">
            {stages.length} · {doneStages}{" "}
            {doneStages === 1 ? "concluída" : "concluídas"}
          </InfoRow>
          {weeks !== null && (
            <InfoRow label="Esforço restante">{formatWeeks(weeks)}</InfoRow>
          )}
          {category && <InfoRow label="Categoria">{category.name}</InfoRow>}
        </dl>
      </div>
    </SummaryCard>
  );
}
