"use client";

import { Icon } from "@/components/ui/icon";
import type { DomainStage, DomainTask } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

const statusLabels = { todo: "A fazer", doing: "Em andamento", done: "Concluída" };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" }).format(
    new Date(`${value}T12:00:00`),
  );
}

export function ProjectRoadmap({
  stages,
  tasks,
}: {
  stages: DomainStage[];
  tasks: DomainTask[];
}) {
  const orderedStages = [...stages].sort((a, b) => a.position - b.position);
  const unstaged = tasks.filter((task) => task.stageId === null);
  const rows = [
    ...orderedStages.map((stage) => ({
      id: stage.id,
      title: stage.name,
      tasks: tasks
        .filter((task) => task.stageId === stage.id)
        .sort((a, b) => a.position - b.position),
    })),
    ...(unstaged.length
      ? [{ id: "unassigned", title: "Sem etapa", tasks: unstaged }]
      : []),
  ];

  if (!rows.length) {
    return (
      <div className="rounded-3xl border border-dashed border-black/15 bg-white/60 px-6 py-14 text-center">
        <Icon name="timeline" size={40} className="mx-auto mb-3 text-[#777b74]" />
        <p className="font-semibold text-[#171916]">Sua linha do tempo começa nas etapas</p>
        <p className="mt-1 text-sm text-[#777b74]">Adicione etapas na visualização Lista para montar o roadmap.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-3xl border border-black/5 bg-[#fafbf8] p-5 sm:p-7">
      <div className="mb-6 flex min-w-[680px] items-center justify-between border-b border-black/10 pb-4">
        <div>
          <p className="text-sm font-semibold text-[#171916]">Linha do tempo</p>
          <p className="mt-1 text-xs text-[#777b74]">Etapas e tarefas do projeto</p>
        </div>
        <div className="flex items-center gap-4 text-xs text-[#777b74]">
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#a5ed52]" />Concluída</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#54bfed]" />Em andamento</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#d8dcd4]" />A fazer</span>
        </div>
      </div>
      <div className="min-w-[680px]">
        {rows.map((row, index) => {
          const done = row.tasks.filter((task) => task.status === "done").length;
          const progress = row.tasks.length ? Math.round((done / row.tasks.length) * 100) : 0;
          return (
            <section key={row.id} className="grid grid-cols-[190px_1fr] gap-6">
              <div className="relative flex gap-3 pb-7">
                <div className="relative flex w-5 shrink-0 justify-center">
                  {index < rows.length - 1 && <span className="absolute top-4 h-full w-px bg-[#d8dcd4]" />}
                  <span className="z-10 mt-1 h-3 w-3 rounded-full border-2 border-[#fafbf8] bg-[#191c18] ring-1 ring-[#191c18]/20" />
                </div>
                <div className="min-w-0">
                  <h3 className="break-words text-sm font-semibold text-[#171916]">{row.title}</h3>
                  <p className="mt-1 text-xs text-[#777b74]">{row.tasks.length} {row.tasks.length === 1 ? "tarefa" : "tarefas"}</p>
                </div>
              </div>
              <div className="pb-7">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="text-[#777b74]">Progresso</span><span className="font-semibold text-[#171916]">{progress}%</span>
                </div>
                <div className="mb-3 h-2 overflow-hidden rounded-full bg-[#e7e9e4]">
                  <div className="h-full rounded-full bg-[#a5ed52] transition-[width]" style={{ width: `${progress}%` }} />
                </div>
                {row.tasks.length > 0 && (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {row.tasks.map((task) => (
                      <li key={task.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-black/5 bg-white px-3 py-2.5 shadow-xs">
                        <span className={cn("h-2 w-2 shrink-0 rounded-full", task.status === "done" ? "bg-[#a5ed52]" : task.status === "doing" ? "bg-[#54bfed]" : "bg-[#d8dcd4]")} />
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#171916]">{task.title}</span>
                        {task.dueDate && <time className="shrink-0 text-[11px] text-[#777b74]">{formatDate(task.dueDate)}</time>}
                        <span className="sr-only">{statusLabels[task.status]}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
