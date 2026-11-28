"use client";

import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import type { ProjectBundle } from "@/lib/data/projects";
import type { IconName } from "@/lib/design/icons";
import type { Weight } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { ProjectKanban } from "./ProjectKanban";
import { ProjectRoadmap } from "./ProjectRoadmap";
import { PillButton, StatusLegend } from "./ProjectSummary";
import { StageList, type TaskFilter } from "./StageList";
import { WEIGHT_LABELS } from "./TaskRow";

export type ProjectView = "lista" | "kanban" | "roadmap";

const VIEW_OPTIONS: { value: "lista" | "kanban"; label: string; icon: IconName }[] =
  [
    { value: "lista", label: "Lista", icon: "list" },
    { value: "kanban", label: "Kanban", icon: "view_kanban" },
  ];

const ROUND_BUTTON =
  "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors";

type ProjectStagesPanelProps = {
  projectId: string;
  data: ProjectBundle;
  view: ProjectView;
  onViewChange: (view: ProjectView) => void;
};

/**
 * Painel "Etapas" da central (Figma "Etapas do projeto"): busca, filtro de
 * esforço e Lista | Kanban no topo; na lista, os chips Todas/Em aberto/
 * Concluídas, "Nova etapa", as etapas e a legenda. A linha do tempo (Roadmap)
 * abre pelo menu ⋮ do projeto e aparece aqui também.
 */
export function ProjectStagesPanel({
  projectId,
  data,
  view,
  onViewChange,
}: ProjectStagesPanelProps) {
  const [status, setStatus] = useState<TaskFilter["status"]>("all");
  const [weight, setWeight] = useState<Weight | null>(null);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [sortByDue, setSortByDue] = useState(false);
  const [addingStage, setAddingStage] = useState(false);

  const { tasks } = data;
  const doneCount = tasks.filter((t) => t.status === "done").length;
  const chips: { value: TaskFilter["status"]; label: string }[] = [
    { value: "all", label: `Todas · ${tasks.length}` },
    { value: "open", label: `Em aberto · ${tasks.length - doneCount}` },
    { value: "done", label: `Concluídas · ${doneCount}` },
  ];
  const isList = view === "lista";

  return (
    <section
      aria-labelledby="stages-title"
      className="flex min-w-0 flex-1 flex-col gap-5 rounded-[30px] bg-[#fafbf8] p-4 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="stages-title"
          className="font-title text-xl leading-[1.3] font-normal text-[#171916]"
        >
          {view === "roadmap" ? "Linha do tempo" : "Etapas"}
        </h2>
        <div className="flex flex-wrap items-center gap-2.5">
          {isList && searchOpen && (
            <input
              type="search"
              aria-label="Buscar tarefas"
              placeholder="Buscar tarefa…"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setQuery("");
                  setSearchOpen(false);
                }
              }}
              className="h-9 w-40 rounded-full border border-[#e2e5de] bg-white px-3.5 text-sm text-[#171916] outline-none placeholder:text-[#777b74] focus-visible:border-[#171916] sm:w-52"
            />
          )}
          {isList && (
            <button
              type="button"
              aria-label="Buscar tarefas"
              aria-pressed={searchOpen}
              onClick={() => {
                if (searchOpen) setQuery("");
                setSearchOpen((open) => !open);
              }}
              className={cn(
                ROUND_BUTTON,
                searchOpen
                  ? "bg-[#171916] text-white"
                  : "bg-white text-[#171916] hover:bg-[#f0f1ed]",
              )}
            >
              <Icon name="search" size={20} />
            </button>
          )}
          {isList && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={
                  weight === null
                    ? "Filtrar por esforço"
                    : `Filtrar por esforço: ${WEIGHT_LABELS[weight]}`
                }
                className={cn(
                  ROUND_BUTTON,
                  weight !== null
                    ? "bg-[#171916] text-white"
                    : "bg-white text-[#171916] hover:bg-[#f0f1ed]",
                )}
              >
                <Icon name="tune" size={20} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Esforço</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={weight === null ? "all" : String(weight)}
                    onValueChange={(value) =>
                      setWeight(value === "all" ? null : (Number(value) as Weight))
                    }
                  >
                    <DropdownMenuRadioItem value="all" closeOnClick>
                      Todos
                    </DropdownMenuRadioItem>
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
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <div
            role="group"
            aria-label="Visualização das tarefas"
            className="flex items-center gap-0.5 rounded-full bg-[#f0f1ed] p-1"
          >
            {VIEW_OPTIONS.map((option) => {
              const active = view === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onViewChange(option.value)}
                  className={cn(
                    "flex h-9 cursor-pointer items-center gap-2 rounded-full pr-4 pl-3.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-[#171916] text-white"
                      : "text-[#171916] hover:bg-black/5",
                  )}
                >
                  <Icon name={option.icon} size={20} className="text-[18px]!" />
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {isList && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Filtrar tarefas"
            className="flex flex-wrap items-center gap-2"
          >
            {chips.map((chip) => {
              const active = status === chip.value;
              return (
                <button
                  key={chip.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatus(chip.value)}
                  className={cn(
                    "flex h-9 cursor-pointer items-center rounded-full px-[18px] text-sm font-medium whitespace-nowrap transition-colors",
                    active
                      ? "bg-[#171916] text-white"
                      : "bg-[#f0f1ed] text-[#171916] hover:bg-[#e2e5de]",
                  )}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
          <PillButton onClick={() => setAddingStage(true)}>Nova etapa</PillButton>
        </div>
      )}

      {view === "lista" && (
        <StageList
          projectId={projectId}
          stages={data.stages}
          tasks={data.tasks}
          aiEnabled={!data.project.ai_disabled}
          filter={{ status, query, weight }}
          sortByDue={sortByDue}
          onToggleSortByDue={() => setSortByDue((value) => !value)}
          addingStage={addingStage}
          onAddingStageChange={setAddingStage}
        />
      )}
      {view === "kanban" && (
        <ProjectKanban projectId={projectId} stages={data.stages} />
      )}
      {view === "roadmap" && (
        <ProjectRoadmap stages={data.stages} tasks={data.tasks} />
      )}

      {isList && (
        <div className="flex flex-col gap-3 text-xs text-[#777b74] md:flex-row md:items-center md:justify-between">
          <p className="flex items-start gap-2">
            <Icon name="info" size={20} className="mt-0.5 text-[14px]!" />
            Arraste etapas e tarefas para reordenar. Clique no nome de uma etapa
            para recolher ou expandir.
          </p>
          <StatusLegend className="shrink-0" />
        </div>
      )}
    </section>
  );
}
