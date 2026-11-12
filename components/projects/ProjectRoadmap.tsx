"use client";

import { useMemo, useState } from "react";
import { useOpenTaskDetail } from "@/components/tasks/TaskDetailProvider";
import { useToday } from "@/components/tasks/use-today";
import { Icon } from "@/components/ui/icon";
import { shortDate, weekRange } from "@/lib/domain/dates";
import type { DomainStage, DomainTask } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

const statusLabels = {
  todo: "A fazer",
  doing: "Em andamento",
  done: "Concluída",
};

function parseDateUtc(ymd: string): number {
  const [y, m, d] = ymd.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

function addDaysUtc(ymd: string, days: number): string {
  const ms = parseDateUtc(ymd) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
  }).format(new Date(`${value}T12:00:00`));
}

export function ProjectRoadmap({
  stages,
  tasks,
}: {
  stages: DomainStage[];
  tasks: DomainTask[];
}) {
  const today = useToday();
  const openDetail = useOpenTaskDetail();
  const [mode, setMode] = useState<"semanas" | "etapas">("semanas");
  const [weekOffset, setWeekOffset] = useState<number>(-1);

  const weekStart = weekRange(today).start;
  const weekColumns = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => {
      const startYmd = addDaysUtc(weekStart, (weekOffset + i) * 7);
      const endYmd = addDaysUtc(startYmd, 6);
      return {
        key: startYmd,
        startYmd,
        endYmd,
        label: shortDate(startYmd).replace(".", ""),
        subLabel: `Sem ${i + 1}`,
        isCurrent: weekOffset + i === 0,
      };
    });
  }, [weekStart, weekOffset]);

  const winStartMs = parseDateUtc(weekColumns[0].startYmd);
  const winEndMs = parseDateUtc(weekColumns[5].endYmd) + 86_399_999;
  const totalWinMs = Math.max(1, winEndMs - winStartMs);
  const currentWeekIdx = weekColumns.findIndex((w) => w.isCurrent);
  const periodLabel = `${shortDate(weekColumns[0].startYmd).replace(".", "")} – ${shortDate(weekColumns[5].endYmd).replace(".", "")}`;

  const orderedStages = [...stages].sort((a, b) => a.position - b.position);
  const unstaged = tasks.filter((task) => task.stageId === null);
  const rows = [
    ...orderedStages.map((stage, idx) => ({
      id: stage.id,
      title: stage.name,
      stage,
      idx,
      tasks: tasks
        .filter((task) => task.stageId === stage.id)
        .sort((a, b) => a.position - b.position),
    })),
    ...(unstaged.length
      ? [
          {
            id: "unassigned",
            title: "Sem etapa",
            stage: null,
            idx: orderedStages.length,
            tasks: unstaged,
          },
        ]
      : []),
  ];

  if (!rows.length) {
    return (
      <div className="rounded-[30px] border border-dashed border-black/15 bg-[#fafbf8] px-6 py-14 text-center">
        <Icon
          name="timeline"
          size={40}
          className="mx-auto mb-3 text-[#777b74]"
        />
        <p className="font-semibold text-[#171916]">
          Sua linha do tempo começa nas etapas
        </p>
        <p className="mt-1 text-sm text-[#777b74]">
          Adicione etapas na visualização Lista para montar o roadmap.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-[30px] border border-black/5 bg-[#fafbf8] p-5 sm:p-7 shadow-2xs">
      <div className="mb-6 flex flex-wrap min-w-[680px] items-center justify-between gap-4 border-b border-black/10 pb-4">
        <div>
          <p className="text-base font-semibold text-[#171916]">
            Linha do tempo
          </p>
          <p className="mt-0.5 text-xs text-[#777b74]">
            Visualize por semanas ou por etapas e clique em uma tarefa para
            editar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Alternador Semanas | Etapas */}
          <div className="flex items-center rounded-full bg-[#f0f1ed] p-1 gap-0.5">
            {(
              [
                { id: "semanas", label: "Por semanas" },
                { id: "etapas", label: "Por etapas" },
              ] as const
            ).map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                    active
                      ? "bg-[#191c18] text-white shadow-2xs"
                      : "text-[#191c18] hover:bg-black/5",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {mode === "semanas" && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWeekOffset(-1)}
                className="rounded-full bg-[#f0f1ed] px-3 py-1 text-xs font-medium text-[#191c18] hover:bg-[#e4e6e0] cursor-pointer"
              >
                Hoje
              </button>
              <div className="flex items-center gap-1 rounded-full bg-[#f0f1ed] px-1.5 py-1 text-xs font-medium text-[#191c18]">
                <button
                  type="button"
                  aria-label="Semanas anteriores"
                  onClick={() => setWeekOffset((w) => w - 6)}
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#191c18] shadow-2xs hover:bg-black/5 cursor-pointer"
                >
                  <Icon name="chevron_left" size={20} />
                </button>
                <span className="px-2">{periodLabel}</span>
                <button
                  type="button"
                  aria-label="Próximas semanas"
                  onClick={() => setWeekOffset((w) => w + 6)}
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#191c18] shadow-2xs hover:bg-black/5 cursor-pointer"
                >
                  <Icon name="chevron_right" size={20} />
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3 text-xs text-[#777b74]">
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-full bg-[#a5ed52]" />
              Concluída
            </span>
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-full bg-[#54bfed]" />
              Em andamento
            </span>
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-full bg-[#ffd238]" />A fazer
            </span>
          </div>
        </div>
      </div>

      {mode === "semanas" ? (
        <div className="min-w-[740px] rounded-[24px] bg-[#f0f1ed] p-4 relative">
          {currentWeekIdx >= 0 && (
            <div
              className="pointer-events-none absolute top-0 bottom-0 rounded-[18px] bg-white/80 shadow-2xs"
              style={{
                left: `calc(180px + (100% - 180px) * (${currentWeekIdx} / 6))`,
                width: "calc((100% - 180px) / 6)",
              }}
            />
          )}

          <div className="relative z-10 flex items-center pb-3 text-[11px] font-medium text-[#777b74]">
            <div className="w-[180px] shrink-0 pl-2">Etapa / Entrega</div>
            <div className="grid flex-1 grid-cols-6">
              {weekColumns.map((w, idx) => (
                <div
                  key={w.key}
                  className={cn(
                    "px-2 flex flex-col",
                    idx === currentWeekIdx
                      ? "font-semibold text-[#191c18]"
                      : "text-[#777b74]",
                  )}
                >
                  <span className="text-[10px] opacity-75">{w.subLabel}</span>
                  <span>{w.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 flex flex-col divide-y divide-black/5">
            {rows.map((row) => {
              const done = row.tasks.filter((t) => t.status === "done").length;
              const doing = row.tasks.filter(
                (t) => t.status === "doing",
              ).length;
              const progress = row.tasks.length
                ? Math.round((done / row.tasks.length) * 100)
                : 0;
              const isAllDone = row.tasks.length > 0 && done === row.tasks.length;
              const isDoing = !isAllDone && (doing > 0 || done > 0);

              let startCol = Math.min(
                5.0,
                row.idx * (5.4 / Math.max(1, rows.length)) + 0.1,
              );
              let spanCols = Math.min(
                6 - startCol,
                Math.max(1.2, 5.4 / Math.max(1, rows.length) - 0.15),
              );
              const datedMs = row.tasks
                .filter((t) => t.dueDate !== null)
                .map((t) => parseDateUtc(t.dueDate!));
              if (datedMs.length > 0) {
                const minMs = Math.min(...datedMs) - 3 * 86_400_000;
                const maxMs = Math.max(...datedMs) + 3 * 86_400_000;
                const rawStart = ((minMs - winStartMs) / totalWinMs) * 6;
                const rawEnd = ((maxMs - winStartMs) / totalWinMs) * 6;
                startCol = Math.min(5.2, Math.max(0, rawStart));
                spanCols = Math.min(
                  6 - startCol,
                  Math.max(0.9, rawEnd - startCol),
                );
              }

              return (
                <div key={row.id} className="py-3 flex flex-col gap-2">
                  <div className="flex items-center min-h-[54px]">
                    <div className="w-[180px] shrink-0 pr-3 pl-2">
                      <h3 className="truncate text-xs font-semibold text-[#191c18]">
                        {row.title}
                      </h3>
                      <p className="text-[11px] text-[#777b74]">
                        {row.tasks.length}{" "}
                        {row.tasks.length === 1 ? "tarefa" : "tarefas"} ·{" "}
                        {progress}%
                      </p>
                    </div>
                    <div className="relative flex-1 h-[48px]">
                      <div className="pointer-events-none absolute inset-0 grid grid-cols-6">
                        {weekColumns.map((w) => (
                          <div
                            key={w.key}
                            className="border-l border-black/[0.04] first:border-l-0"
                          />
                        ))}
                      </div>
                      <div
                        style={{
                          left: `${(startCol / 6) * 100}%`,
                          width: `${(spanCols / 6) * 100}%`,
                        }}
                        className={cn(
                          "absolute inset-y-1 flex items-center justify-between gap-2 rounded-[14px] px-3 text-xs font-medium shadow-2xs",
                          isAllDone
                            ? "bg-[#a5ed52] text-[#22340b]"
                            : isDoing
                              ? "bg-[#54bfed] text-[#102e3d]"
                              : "bg-[#ffd238] text-[#262626]",
                        )}
                      >
                        <span className="truncate">{row.title}</span>
                        <span className="shrink-0 text-[11px] font-semibold">
                          {progress}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {row.tasks.length > 0 && (
                    <ul className="pl-[180px] flex flex-wrap gap-1.5">
                      {row.tasks.map((task) => (
                        <li key={task.id}>
                          <button
                            type="button"
                            onClick={() => openDetail?.(task.id)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-black/5 bg-white px-3 py-1 text-xs font-medium text-[#171916] shadow-2xs hover:bg-[#fafbf8] cursor-pointer"
                          >
                            <span
                              className={cn(
                                "h-2 w-2 shrink-0 rounded-full",
                                task.status === "done"
                                  ? "bg-[#a5ed52]"
                                  : task.status === "doing"
                                    ? "bg-[#54bfed]"
                                    : "bg-[#ffd238]",
                              )}
                            />
                            <span className="truncate max-w-[200px]">
                              {task.title}
                            </span>
                            {task.dueDate && (
                              <time className="shrink-0 text-[10px] text-[#777b74]">
                                {formatDate(task.dueDate)}
                              </time>
                            )}
                            <span className="sr-only">
                              {statusLabels[task.status]}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="min-w-[680px]">
          {rows.map((row, index) => {
            const done = row.tasks.filter(
              (task) => task.status === "done",
            ).length;
            const progress = row.tasks.length
              ? Math.round((done / row.tasks.length) * 100)
              : 0;
            return (
              <section key={row.id} className="grid grid-cols-[190px_1fr] gap-6">
                <div className="relative flex gap-3 pb-7">
                  <div className="relative flex w-5 shrink-0 justify-center">
                    {index < rows.length - 1 && (
                      <span className="absolute top-4 h-full w-px bg-[#d8dcd4]" />
                    )}
                    <span className="z-10 mt-1 h-3 w-3 rounded-full border-2 border-[#fafbf8] bg-[#191c18] ring-1 ring-[#191c18]/20" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-semibold text-[#171916]">
                      {row.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#777b74]">
                      {row.tasks.length}{" "}
                      {row.tasks.length === 1 ? "tarefa" : "tarefas"}
                    </p>
                  </div>
                </div>
                <div className="pb-7">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="text-[#777b74]">Progresso</span>
                    <span className="font-semibold text-[#171916]">
                      {progress}%
                    </span>
                  </div>
                  <div className="mb-3 h-2 overflow-hidden rounded-full bg-[#e7e9e4]">
                    <div
                      className="h-full rounded-full bg-[#a5ed52] transition-[width]"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  {row.tasks.length > 0 && (
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {row.tasks.map((task) => (
                        <li key={task.id}>
                          <button
                            type="button"
                            onClick={() => openDetail?.(task.id)}
                            className="flex w-full min-w-0 items-center gap-2 rounded-xl border border-black/5 bg-white px-3 py-2.5 text-left shadow-xs hover:border-black/15 cursor-pointer"
                          >
                            <span
                              className={cn(
                                "h-2 w-2 shrink-0 rounded-full",
                                task.status === "done"
                                  ? "bg-[#a5ed52]"
                                  : task.status === "doing"
                                    ? "bg-[#54bfed]"
                                    : "bg-[#ffd238]",
                              )}
                            />
                            <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#171916]">
                              {task.title}
                            </span>
                            {task.dueDate && (
                              <time className="shrink-0 text-[11px] text-[#777b74]">
                                {formatDate(task.dueDate)}
                              </time>
                            )}
                            <span className="sr-only">
                              {statusLabels[task.status]}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
