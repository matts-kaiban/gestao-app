"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { NewProjectDialog } from "@/components/projects/NewProjectDialog";
import { useToday } from "@/components/tasks/use-today";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { toProjectIcon } from "@/components/workspace/WorkspaceWidgets";
import {
  useCategories,
  usePreferences,
  useStageMutation,
  useTaskMutation,
  useWorkspaceData,
} from "@/lib/data/hooks";
import type { StageRow } from "@/lib/data/mappers";
import type { IconName } from "@/lib/design/icons";
import { shortDate, weekRange } from "@/lib/domain/dates";
import { stageProgress } from "@/lib/domain/progress";
import type { DomainTask } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

type ViewMode = "lista" | "kanban" | "roadmap";
type DeliveryStatus = "todo" | "doing" | "done" | "milestone";

const SEMESTER_MONTHS = [
  ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun"],
  ["Jul", "Ago", "Set", "Out", "Nov", "Dez"],
] as const;

const BLUE_STRIPED_BG = {
  backgroundColor: "#54bfed",
  backgroundImage:
    "repeating-linear-gradient(-45deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 7px, transparent 7px, transparent 14px)",
};

type ComputedDelivery = {
  stage: StageRow;
  projectId: string;
  projectName: string;
  projectIcon: IconName;
  categoryId: string | null;
  status: DeliveryStatus;
  progress: number;
  segments: { done: number; doing: number; todo: number };
  tasks: DomainTask[];
  dateLabel: string;
  rangeLabel: string;
  effortLabel: "Leve" | "Média" | "Pesada";
  startCol: number;
  spanCols: number;
};

function parseDateUtc(ymd: string): number {
  const [y, m, d] = ymd.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

function deriveStageStatus(stage: StageRow, tasks: DomainTask[]): DeliveryStatus {
  if (stage.kind === "milestone") return "milestone";
  const finite = tasks.filter((t) => t.recurrence === null);
  if (finite.length === 0) return "todo";
  if (finite.every((t) => t.status === "done")) return "done";
  if (finite.some((t) => t.status === "doing" || t.status === "done"))
    return "doing";
  return "todo";
}

function computeTaskSegments(tasks: DomainTask[]) {
  const finite = tasks.filter((t) => t.recurrence === null);
  let total = 0;
  let done = 0;
  let doing = 0;
  for (const t of finite) {
    total += t.weight;
    if (t.status === "done") done += t.weight;
    else if (t.status === "doing") doing += t.weight;
  }
  if (total === 0) return { done: 0, doing: 0, todo: 100 };
  const donePct = Math.round((done / total) * 100);
  const doingPct = Math.round((doing / total) * 100);
  return {
    done: donePct,
    doing: doingPct,
    todo: Math.max(0, 100 - donePct - doingPct),
  };
}

function computeBarColumns(
  stage: StageRow,
  indexInProject: number,
  totalInProject: number,
  semStartMs: number,
  semEndMs: number,
): { startCol: number; spanCols: number } {
  const totalMs = Math.max(1, semEndMs - semStartMs);
  if (stage.kind === "milestone" && (stage.est_end || stage.est_start)) {
    const ms = parseDateUtc((stage.est_end ?? stage.est_start)!);
    const ratio = (ms - semStartMs) / totalMs;
    const startCol = Math.min(5.1, Math.max(0, ratio * 6 - 0.45));
    return { startCol, spanCols: 1.05 };
  }
  if (stage.est_start || stage.est_end) {
    const startMs = stage.est_start
      ? parseDateUtc(stage.est_start)
      : parseDateUtc(stage.est_end!) - 14 * 86_400_000;
    const endMs = stage.est_end
      ? parseDateUtc(stage.est_end)
      : startMs + Math.max(1, stage.est_weeks ?? 2) * 7 * 86_400_000;
    const rawStart = ((startMs - semStartMs) / totalMs) * 6;
    const rawEnd = ((endMs - semStartMs) / totalMs) * 6;
    const startCol = Math.min(5.2, Math.max(0, rawStart));
    const spanCols = Math.min(
      6 - startCol,
      Math.max(0.85, rawEnd - startCol),
    );
    return { startCol, spanCols };
  }
  // Distribuir automaticamente pela linha quando ainda não há datas definidas
  const count = Math.max(1, totalInProject);
  const slot = 5.6 / count;
  const startCol = Math.min(5.0, indexInProject * slot + 0.1);
  const spanCols = Math.min(6 - startCol, Math.max(0.95, slot - 0.16));
  return { startCol, spanCols };
}

export function WorkspaceBoard() {
  const router = useRouter();
  const today = useToday();
  const weekStart = weekRange(today).start;
  const { data } = useWorkspaceData(weekStart);
  const { data: categories = [] } = useCategories();
  const { data: preferences } = usePreferences();
  const stageMutation = useStageMutation();
  const taskMutation = useTaskMutation();

  const [viewMode, setViewMode] = useState<ViewMode>("roadmap");
  const [didInitView, setDidInitView] = useState(false);

  useEffect(() => {
    if (preferences && !didInitView) {
      const map: Record<string, ViewMode> = {
        Lista: "lista",
        Kanban: "kanban",
        Roadmap: "roadmap",
      };
      setViewMode(map[preferences.defaultView] ?? "roadmap");
      setDidInitView(true);
    }
  }, [preferences, didInitView]);

  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Semestre visível no Roadmap (0 = Jan–Jun, 1 = Jul–Dez)
  const [todayYear, todayMonth, todayDay] = today.split("-").map(Number);
  const [semYear, setSemYear] = useState(todayYear);
  const [semHalf, setSemHalf] = useState<0 | 1>(todayMonth >= 7 ? 1 : 0);

  const [selectedStageId, setSelectedStageId] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [showAllDoneKanban, setShowAllDoneKanban] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    doing: true,
    todo: true,
    done: false,
  });

  // Estado do diálogo de Criar / Editar Entrega
  const [stageDialogOpen, setStageDialogOpen] = useState(false);
  const [editingStage, setEditingStage] = useState<StageRow | null>(null);
  const [stageProjectId, setStageProjectId] = useState("");
  const [stageName, setStageName] = useState("");
  const [stageKind, setStageKind] = useState<"stage" | "milestone">("stage");
  const [stageStart, setStageStart] = useState("");
  const [stageEnd, setStageEnd] = useState("");

  const projects = data?.projects ?? [];
  const stages = data?.stages ?? [];
  const tasks = data?.tasks ?? [];
  const weeklyFocus = data?.weeklyFocus ?? null;

  const semStartMs = Date.UTC(semYear, semHalf * 6, 1);
  const semEndMs = Date.UTC(semYear, semHalf * 6 + 6, 0, 23, 59, 59);
  const months = SEMESTER_MONTHS[semHalf];
  const semesterLabel = `${months[0]} – ${months[5]} ${semYear}`;

  const isCurrentSemester =
    semYear === todayYear && semHalf === (todayMonth >= 7 ? 1 : 0);
  const currentMonthIdx = isCurrentSemester ? (todayMonth - 1) % 6 : -1;
  const todayColPosition = isCurrentSemester
    ? currentMonthIdx + Math.min(0.95, Math.max(0.05, todayDay / 31))
    : null;
  const todayBadgeLabel = `Hoje · ${shortDate(today).replace(".", "")}`;

  // Monta as entregas reais a partir das etapas e tarefas
  const allDeliveries = useMemo<ComputedDelivery[]>(() => {
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const stagesByProject = new Map<string, StageRow[]>();
    for (const s of stages) {
      const list = stagesByProject.get(s.project_id) ?? [];
      list.push(s);
      stagesByProject.set(s.project_id, list);
    }

    const out: ComputedDelivery[] = [];
    for (const [projId, projStages] of stagesByProject) {
      const project = projectMap.get(projId);
      if (!project) continue;
      const ordered = [...projStages].sort((a, b) => a.position - b.position);
      ordered.forEach((stage, idx) => {
        const stageTasks = tasks
          .filter((t) => t.stageId === stage.id)
          .sort((a, b) => a.position - b.position);
        const status = deriveStageStatus(stage, stageTasks);
        const progress = stageProgress(stage.id, tasks);
        const segments = computeTaskSegments(stageTasks);

        const dateStr = stage.est_end ?? stage.est_start ?? project.deadline;
        const dateLabel = dateStr
          ? shortDate(dateStr.slice(0, 10)).replace(".", "")
          : stage.est_weeks
            ? `~${stage.est_weeks} sem.`
            : "Sem data";

        let rangeLabel = dateLabel;
        if (stage.est_start && stage.est_end) {
          const sLabel = shortDate(stage.est_start.slice(0, 10)).replace(".", "");
          const eLabel = shortDate(stage.est_end.slice(0, 10)).replace(".", "");
          const diffDays = Math.ceil(
            (parseDateUtc(stage.est_end) - parseDateUtc(today)) / 86_400_000,
          );
          const diffText =
            diffDays > 0
              ? ` · faltam ${diffDays} ${diffDays === 1 ? "dia" : "dias"}`
              : diffDays === 0
                ? " · vence hoje"
                : "";
          rangeLabel = `${sLabel} – ${eLabel}${diffText}`;
        }

        const maxWeight = stageTasks.reduce(
          (max, t) => Math.max(max, t.weight),
          1,
        );
        const effortLabel: "Leve" | "Média" | "Pesada" =
          maxWeight === 3 ? "Pesada" : maxWeight === 2 ? "Média" : "Leve";

        const { startCol, spanCols } = computeBarColumns(
          stage,
          idx,
          ordered.length,
          semStartMs,
          semEndMs,
        );

        out.push({
          stage,
          projectId: project.id,
          projectName: project.name,
          projectIcon: toProjectIcon(project.icon),
          categoryId: project.category_id,
          status,
          progress,
          segments,
          tasks: stageTasks,
          dateLabel,
          rangeLabel,
          effortLabel,
          startCol,
          spanCols,
        });
      });
    }
    return out;
  }, [projects, stages, tasks, semStartMs, semEndMs, today]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (categoryFilter !== "all" && p.category_id !== categoryFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      if (p.name.toLowerCase().includes(normalizedQuery)) return true;
      return allDeliveries.some(
        (d) =>
          d.projectId === p.id &&
          d.stage.name.toLowerCase().includes(normalizedQuery),
      );
    });
  }, [projects, categoryFilter, normalizedQuery, allDeliveries]);

  const filteredDeliveries = useMemo(() => {
    return allDeliveries.filter((d) => {
      if (categoryFilter !== "all" && d.categoryId !== categoryFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        d.stage.name.toLowerCase().includes(normalizedQuery) ||
        d.projectName.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [allDeliveries, categoryFilter, normalizedQuery]);

  const todoList = filteredDeliveries.filter(
    (d) => d.status === "todo" || d.status === "milestone",
  );
  const doingList = filteredDeliveries.filter((d) => d.status === "doing");
  const doneList = filteredDeliveries.filter((d) => d.status === "done");

  const activePopoverDelivery =
    filteredDeliveries.find((d) => d.stage.id === selectedStageId) ?? null;

  const prevSemester = () => {
    if (semHalf === 1) setSemHalf(0);
    else {
      setSemYear((y) => y - 1);
      setSemHalf(1);
    }
  };

  const nextSemester = () => {
    if (semHalf === 0) setSemHalf(1);
    else {
      setSemYear((y) => y + 1);
      setSemHalf(0);
    }
  };

  const goTodaySemester = () => {
    setSemYear(todayYear);
    setSemHalf(todayMonth >= 7 ? 1 : 0);
  };

  const openCreateStageDialog = (defaultProjectId?: string) => {
    const pid = defaultProjectId ?? filteredProjects[0]?.id ?? projects[0]?.id ?? "";
    setEditingStage(null);
    setStageProjectId(pid);
    setStageName("");
    setStageKind("stage");
    setStageStart("");
    setStageEnd("");
    setStageDialogOpen(true);
  };

  const openEditStageDialog = (stage: StageRow) => {
    setEditingStage(stage);
    setStageProjectId(stage.project_id);
    setStageName(stage.name);
    setStageKind(stage.kind === "milestone" ? "milestone" : "stage");
    setStageStart(stage.est_start?.slice(0, 10) ?? "");
    setStageEnd(stage.est_end?.slice(0, 10) ?? "");
    setStageDialogOpen(true);
  };

  const handleSaveStage = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = stageName.trim();
    if (!trimmed || !stageProjectId) return;

    if (editingStage) {
      stageMutation.mutate(
        {
          type: "update",
          id: editingStage.id,
          patch: {
            name: trimmed,
            kind: stageKind,
            estStart: stageStart || null,
            estEnd: stageEnd || null,
          },
        },
        {
          onSuccess: () => {
            setStageDialogOpen(false);
            toast("Entrega atualizada");
          },
          onError: () => toast.error("Não foi possível atualizar a entrega."),
        },
      );
    } else {
      stageMutation.mutate(
        {
          type: "create",
          input: {
            projectId: stageProjectId,
            name: trimmed,
            kind: stageKind,
            estStart: stageStart || null,
            estEnd: stageEnd || null,
          },
        },
        {
          onSuccess: () => {
            setStageDialogOpen(false);
            toast("Entrega criada");
          },
          onError: () => toast.error("Não foi possível criar a entrega."),
        },
      );
    }
  };

  const handleDeleteStage = () => {
    if (!editingStage) return;
    stageMutation.mutate(
      { type: "delete", id: editingStage.id },
      {
        onSuccess: () => {
          setStageDialogOpen(false);
          if (selectedStageId === editingStage.id) setSelectedStageId(null);
          toast("Entrega removida");
        },
        onError: () => toast.error("Não foi possível remover a entrega."),
      },
    );
  };

  const handleStartDelivery = (d: ComputedDelivery) => {
    const firstTodo = d.tasks.find((t) => t.status === "todo");
    if (firstTodo) {
      taskMutation.mutate(
        { type: "update", id: firstTodo.id, patch: { status: "doing" } },
        {
          onSuccess: () => toast(`Entrega "${d.stage.name}" iniciada`),
        },
      );
    } else {
      router.push(`/projetos/${d.projectId}`);
    }
  };

  const handleToggleChecklistTask = (task: DomainTask) => {
    const nextStatus = task.status === "done" ? "todo" : "done";
    taskMutation.mutate({
      type: "update",
      id: task.id,
      patch: { status: nextStatus },
    });
  };

  const handleAddChecklistTask = (e: FormEvent, d: ComputedDelivery) => {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    taskMutation.mutate(
      {
        type: "create",
        input: {
          projectId: d.projectId,
          stageId: d.stage.id,
          title: trimmed,
          weight: 1,
        },
      },
      {
        onSuccess: () => setNewTaskTitle(""),
        onError: () => toast.error("Não foi possível adicionar a tarefa."),
      },
    );
  };

  return (
    <section className="flex-1 min-w-0 w-full rounded-[30px] border border-black/5 bg-[#fafbf8] p-6 sm:p-[26px] shadow-2xs flex flex-col gap-5">
      {/* Cabeçalho Linha 1: Título e Seletor de Visualização */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-[22px] font-medium tracking-tight text-[#191c18]">
          {viewMode === "roadmap" ? "Linha do tempo" : "Entregas"}
        </h2>

        <div className="flex flex-wrap items-center gap-2.5">
          {searchOpen && (
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar entrega ou projeto..."
              autoFocus
              className="h-9 w-48 rounded-full border border-black/10 bg-white px-3.5 text-xs text-[#191c18] placeholder:text-[#777b74] outline-none"
            />
          )}
          <button
            type="button"
            aria-label="Buscar entregas"
            onClick={() => {
              setSearchOpen((prev) => {
                if (prev) setSearchQuery("");
                return !prev;
              });
            }}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-full shadow-2xs border border-black/5 transition-colors cursor-pointer",
              searchOpen
                ? "bg-[#191c18] text-white"
                : "bg-white text-[#191c18] hover:bg-black/5",
            )}
          >
            <Icon name="search" size={20} />
          </button>

          {projects.length > 0 && (
            <button
              type="button"
              onClick={() => openCreateStageDialog()}
              aria-label="Nova entrega"
              className="flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-medium text-[#191c18] shadow-2xs border border-black/5 hover:bg-black/5 transition-colors cursor-pointer"
            >
              <Icon name="add" size={20} />
              <span className="hidden sm:inline">Nova entrega</span>
            </button>
          )}

          {/* Alternador Lista | Kanban | Roadmap */}
          <div
            role="tablist"
            aria-label="Visualização do Workspace"
            className="flex items-center rounded-full bg-[#f0f1ed] p-1 gap-1"
          >
            {(
              [
                { id: "lista", label: "Lista", icon: "list" },
                { id: "kanban", label: "Kanban", icon: "view_kanban" },
                { id: "roadmap", label: "Roadmap", icon: "timeline" },
              ] as const
            ).map((tab) => {
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(tab.id)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer",
                    active
                      ? "bg-[#191c18] text-white shadow-2xs"
                      : "text-[#191c18] hover:bg-black/5",
                  )}
                >
                  <Icon
                    name={tab.icon}
                    size={20}
                    className={active ? "text-white" : "text-[#191c18]"}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Cabeçalho Linha 2: Filtros de Categoria e Período */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={cn(
              "rounded-full px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              categoryFilter === "all"
                ? "bg-[#191c18] text-white"
                : "bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
            )}
          >
            Todos os projetos
          </button>
          {categories.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={cn(
                  "rounded-full px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-[#191c18] text-white"
                    : "bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
                )}
              >
                {cat.name}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goTodaySemester}
            className="rounded-full bg-[#f0f1ed] px-3.5 py-1.5 text-xs font-medium text-[#191c18] hover:bg-[#e4e6e0] transition-colors cursor-pointer"
          >
            Hoje
          </button>

          <div className="flex items-center gap-1.5 rounded-full bg-[#f0f1ed] px-2 py-1 text-xs font-medium text-[#191c18]">
            <button
              type="button"
              onClick={prevSemester}
              aria-label="Semestre anterior"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#191c18] shadow-2xs hover:bg-black/5 cursor-pointer"
            >
              <Icon name="chevron_left" size={20} />
            </button>
            <span className="px-2">{semesterLabel}</span>
            <button
              type="button"
              onClick={nextSemester}
              aria-label="Próximo semestre"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#191c18] shadow-2xs hover:bg-black/5 cursor-pointer"
            >
              <Icon name="chevron_right" size={20} />
            </button>
          </div>
        </div>
      </div>

      {/* Estado vazio quando não há projetos */}
      {projects.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-[24px] bg-[#f0f1ed] px-6 py-14 text-center">
          <Icon name="timeline" size={40} className="text-[#777b74]" />
          <div className="flex flex-col gap-1">
            <h3 className="text-base font-semibold text-[#191c18]">
              Seu Workspace está pronto para o primeiro projeto
            </h3>
            <p className="text-xs text-[#777b74] max-w-md">
              Crie um projeto para organizar suas entregas no Roadmap, no Kanban
              e na Lista.
            </p>
          </div>
          <NewProjectDialog
            trigger={
              <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#191c18] px-4.5 py-2.5 text-xs font-medium text-white shadow-xs hover:bg-black transition-colors cursor-pointer">
                <Icon name="add" size={20} className="text-white" />
                <span>Criar primeiro projeto</span>
              </span>
            }
          />
        </div>
      )}

      {/* CONTEÚDO PRINCIPAL: 1. ROADMAP */}
      {projects.length > 0 && viewMode === "roadmap" && (
        <div className="relative rounded-[24px] bg-[#f0f1ed] p-4 sm:p-5 overflow-x-auto">
          <div className="min-w-[820px] relative">
            {/* Destaque de fundo do mês atual */}
            {currentMonthIdx >= 0 && (
              <div
                className="pointer-events-none absolute top-0 bottom-0 rounded-[18px] bg-white/85 shadow-2xs"
                style={{
                  left: `calc(148px + (100% - 148px) * (${currentMonthIdx} / 6))`,
                  width: "calc((100% - 148px) / 6)",
                }}
              />
            )}

            {/* Linha vertical "Hoje" */}
            {todayColPosition !== null && (
              <div
                className="pointer-events-none absolute top-7 bottom-2 z-20 flex flex-col items-center"
                style={{
                  left: `calc(148px + (100% - 148px) * (${todayColPosition} / 6))`,
                  transform: "translateX(-50%)",
                }}
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#191c18]" />
                <div className="w-[1.5px] flex-1 bg-[#191c18]" />
                <span className="mt-0.5 rounded-full bg-[#191c18] px-3 py-1 text-[11px] font-medium text-white shadow-xs whitespace-nowrap">
                  {todayBadgeLabel}
                </span>
              </div>
            )}

            {/* Cabeçalho das colunas (Projetos + Meses) */}
            <div className="relative z-10 flex items-center pb-3 text-[11px] font-medium text-[#777b74]">
              <div className="w-[148px] shrink-0 pl-2">Projetos</div>
              <div className="grid flex-1 grid-cols-6">
                {months.map((m, idx) => (
                  <div
                    key={m}
                    className={cn(
                      "px-2",
                      idx === currentMonthIdx
                        ? "font-semibold text-[#191c18]"
                        : "text-[#777b74]",
                    )}
                  >
                    {m}
                  </div>
                ))}
              </div>
            </div>

            {/* Linhas de Projetos */}
            <div className="relative z-10 flex flex-col divide-y divide-black/5">
              {filteredProjects.map((project) => {
                const rowDeliveries = filteredDeliveries.filter(
                  (d) => d.projectId === project.id,
                );
                const isStarred = weeklyFocus?.projectId === project.id;

                return (
                  <div
                    key={project.id}
                    className="flex items-center min-h-[104px] py-3"
                  >
                    {/* Coluna Nome do Projeto */}
                    <div className="w-[148px] shrink-0 pr-3 pl-2 flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => router.push(`/projetos/${project.id}`)}
                        className="truncate text-left text-[13px] font-medium text-[#191c18] hover:underline cursor-pointer"
                      >
                        {project.name}
                      </button>
                      {isStarred && (
                        <Icon
                          name="stars"
                          size={20}
                          className="text-[#191c18] shrink-0"
                        />
                      )}
                    </div>

                    {/* Faixa de barras do projeto */}
                    <div className="relative flex-1 h-[62px]">
                      {/* Linhas de grade verticais sutis */}
                      <div className="pointer-events-none absolute inset-0 grid grid-cols-6">
                        {months.map((m) => (
                          <div
                            key={m}
                            className="border-l border-black/[0.04] first:border-l-0"
                          />
                        ))}
                      </div>

                      {rowDeliveries.length === 0 ? (
                        <div className="flex h-full items-center pl-3">
                          <button
                            type="button"
                            onClick={() => openCreateStageDialog(project.id)}
                            className="inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1.5 text-xs font-medium text-[#777b74] hover:text-[#191c18] shadow-2xs cursor-pointer"
                          >
                            <Icon name="add" size={20} />
                            <span>Adicionar entrega</span>
                          </button>
                        </div>
                      ) : (
                        rowDeliveries.map((bar) => {
                          const leftPct = (bar.startCol / 6) * 100;
                          const widthPct = (bar.spanCols / 6) * 100;
                          const isSelected = selectedStageId === bar.stage.id;

                          if (bar.status === "milestone") {
                            return (
                              <button
                                key={bar.stage.id}
                                type="button"
                                onClick={() =>
                                  setSelectedStageId((prev) =>
                                    prev === bar.stage.id ? null : bar.stage.id,
                                  )
                                }
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`,
                                }}
                                className={cn(
                                  "absolute top-1/2 -translate-y-1/2 flex h-[38px] items-center justify-center gap-1.5 rounded-full bg-[#191c18] px-3.5 text-xs font-medium text-white shadow-xs cursor-pointer hover:scale-[1.01] transition-transform",
                                  isSelected && "ring-2 ring-[#54bfed]",
                                )}
                              >
                                <Icon
                                  name="flag"
                                  size={20}
                                  className="text-white shrink-0"
                                />
                                <span className="truncate">
                                  {bar.stage.name}
                                </span>
                              </button>
                            );
                          }

                          const isDone = bar.status === "done";
                          const isDoing = bar.status === "doing";
                          const subtitle = isDoing
                            ? `${bar.tasks.length} ${bar.tasks.length === 1 ? "tarefa" : "tarefas"} · ${bar.progress}%`
                            : bar.dateLabel;

                          return (
                            <div
                              key={bar.stage.id}
                              style={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                ...(isDoing ? BLUE_STRIPED_BG : {}),
                              }}
                              onClick={() =>
                                setSelectedStageId((prev) =>
                                  prev === bar.stage.id ? null : bar.stage.id,
                                )
                              }
                              className={cn(
                                "absolute inset-y-0 flex items-center justify-between gap-2 rounded-[16px] px-3.5 py-2 transition-transform cursor-pointer hover:scale-[1.01]",
                                isDone && "bg-[#a5ed52] text-[#22340b]",
                                isDoing && "text-[#102e3d] shadow-xs",
                                bar.status === "todo" &&
                                  "bg-[#ffd238] text-[#262626]",
                                isSelected && "ring-2 ring-[#191c18]/25",
                              )}
                            >
                              <div className="min-w-0 flex flex-col">
                                <span className="truncate text-[10px] opacity-75 leading-tight">
                                  {subtitle}
                                </span>
                                <span className="truncate text-[13px] font-medium leading-tight mt-0.5">
                                  {bar.stage.name}
                                </span>
                              </div>

                              {isDone && (
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#35815a]">
                                  <Icon name="check" size={20} />
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Popover · Detalhes da entrega selecionada */}
            {activePopoverDelivery && (
              <div
                className="mt-4 sm:mt-0 sm:absolute z-30 w-full sm:w-[300px] rounded-[22px] border border-black/5 bg-white p-4.5 shadow-xl"
                style={{
                  top: "52px",
                  left: `calc(148px + (100% - 148px) * (${Math.min(3.5, Math.max(0.2, activePopoverDelivery.startCol))} / 6))`,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-semibold text-[#191c18]">
                      {activePopoverDelivery.stage.name}
                    </h3>
                    <p className="truncate text-[11px] text-[#777b74]">
                      {activePopoverDelivery.projectName}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        openEditStageDialog(activePopoverDelivery.stage)
                      }
                      aria-label="Editar entrega"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] cursor-pointer"
                    >
                      <Icon name="edit" size={20} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedStageId(null)}
                      aria-label="Fechar detalhes da entrega"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] cursor-pointer"
                    >
                      <Icon name="close" size={20} />
                    </button>
                  </div>
                </div>

                {/* Badges de Status e Energia */}
                <div className="mt-3 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f1ed] px-2.5 py-0.5 text-[11px] font-medium text-[#191c18]">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        activePopoverDelivery.status === "done" &&
                          "bg-[#a5ed52]",
                        activePopoverDelivery.status === "doing" &&
                          "bg-[#54bfed]",
                        activePopoverDelivery.status === "todo" &&
                          "bg-[#ffd238]",
                        activePopoverDelivery.status === "milestone" &&
                          "bg-[#191c18]",
                      )}
                    />
                    {activePopoverDelivery.status === "done"
                      ? "Feito"
                      : activePopoverDelivery.status === "doing"
                        ? "Fazendo"
                        : activePopoverDelivery.status === "milestone"
                          ? "Marco"
                          : "A fazer"}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#e6f4ea] px-2.5 py-0.5 text-[11px] font-medium text-[#35815a]">
                    🍃 {activePopoverDelivery.effortLabel}
                  </span>
                </div>

                {/* Prazo e Progresso */}
                <div className="mt-3.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1 text-[#777b74]">
                      <Icon name="today" size={20} />
                      <span>{activePopoverDelivery.rangeLabel}</span>
                    </span>
                    <span className="font-semibold text-[#191c18]">
                      {activePopoverDelivery.progress}%
                    </span>
                  </div>
                  <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-[#f0f1ed] gap-0.5">
                    {activePopoverDelivery.segments.done > 0 && (
                      <div
                        style={{
                          width: `${activePopoverDelivery.segments.done}%`,
                        }}
                        className="bg-[#a5ed52] rounded-full"
                      />
                    )}
                    {activePopoverDelivery.segments.doing > 0 && (
                      <div
                        style={{
                          width: `${activePopoverDelivery.segments.doing}%`,
                        }}
                        className="bg-[#54bfed] rounded-full"
                      />
                    )}
                    {activePopoverDelivery.segments.todo > 0 && (
                      <div
                        style={{
                          width: `${activePopoverDelivery.segments.todo}%`,
                        }}
                        className="bg-[#ffd238] rounded-full"
                      />
                    )}
                  </div>
                </div>

                {/* Checklist real de tarefas da entrega */}
                <div className="mt-3.5 flex flex-col gap-1.5 max-h-44 overflow-y-auto">
                  {activePopoverDelivery.tasks.map((task) => {
                    const isDone = task.status === "done";
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => handleToggleChecklistTask(task)}
                        className="flex items-center gap-2.5 rounded-[12px] bg-[#f0f1ed] px-3 py-2 text-left text-xs transition-colors hover:bg-[#e6e8e2] cursor-pointer"
                      >
                        {isDone ? (
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center text-[#35815a]">
                            <Icon name="check" size={20} />
                          </span>
                        ) : (
                          <span className="h-4 w-4 shrink-0 rounded-full border border-black/20 bg-white" />
                        )}
                        <span
                          className={cn(
                            "truncate",
                            isDone
                              ? "line-through text-[#777b74]"
                              : "font-medium text-[#191c18]",
                          )}
                        >
                          {task.title}
                        </span>
                      </button>
                    );
                  })}

                  <form
                    onSubmit={(e) =>
                      handleAddChecklistTask(e, activePopoverDelivery)
                    }
                    className="flex items-center gap-1.5 pt-1"
                  >
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Adicionar tarefa na entrega..."
                      className="h-8 flex-1 rounded-[10px] border border-black/10 bg-[#fafbf8] px-2.5 text-xs text-[#191c18] placeholder:text-[#777b74] outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Adicionar tarefa"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0] cursor-pointer"
                    >
                      <Icon name="add" size={20} />
                    </button>
                  </form>
                </div>

                {/* Botão Continuar entrega */}
                <button
                  type="button"
                  onClick={() =>
                    router.push(`/projetos/${activePopoverDelivery.projectId}`)
                  }
                  className="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#191c18] py-2.5 text-xs font-medium text-white shadow-xs hover:bg-black transition-colors cursor-pointer"
                >
                  <Icon name="play_arrow" size={20} className="text-white" />
                  <span>Continuar entrega</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CONTEÚDO PRINCIPAL: 2. KANBAN */}
      {projects.length > 0 && viewMode === "kanban" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Coluna 1: A fazer */}
          <div className="flex flex-col gap-3 rounded-[24px] bg-[#f0f1ed] p-4">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#ffd238]" />
                <h3 className="text-xs font-semibold text-[#191c18]">
                  A fazer
                </h3>
                <span className="text-xs text-[#777b74]">
                  {todoList.length}
                </span>
              </div>
              <button
                type="button"
                aria-label="Nova entrega em A fazer"
                onClick={() => openCreateStageDialog()}
                className="flex h-6 w-6 items-center justify-center rounded-full text-[#777b74] hover:bg-black/5 cursor-pointer"
              >
                <Icon name="add" size={20} />
              </button>
            </div>

            <div className="flex flex-col gap-2.5">
              {todoList.map((item) =>
                item.status === "milestone" ? (
                  <div
                    key={item.stage.id}
                    onClick={() => openEditStageDialog(item.stage)}
                    className="flex items-center justify-between rounded-[18px] bg-[#191c18] p-3.5 text-white shadow-xs cursor-pointer hover:bg-black transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10">
                        <Icon name="flag" size={20} className="text-white" />
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="truncate text-[10px] text-white/70">
                          Marco · {item.projectName}
                        </span>
                        <span className="truncate text-sm font-medium">
                          {item.stage.name}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#ffd238] px-2.5 py-0.5 text-[11px] font-semibold text-[#191c18]">
                      {item.dateLabel}
                    </span>
                  </div>
                ) : (
                  <div
                    key={item.stage.id}
                    className="flex flex-col gap-3 rounded-[18px] bg-white p-4 shadow-2xs border border-black/5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="h-5 w-5 shrink-0 rounded-full border border-black/15" />
                        <span className="truncate text-sm font-medium text-[#191c18]">
                          {item.stage.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`Editar ${item.stage.name}`}
                        onClick={() => openEditStageDialog(item.stage)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] cursor-pointer"
                      >
                        <Icon name="more_vert" size={20} />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#777b74]">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f1ed] px-2.5 py-1 text-[#191c18]">
                        <Icon name={item.projectIcon} size={20} />
                        <span>{item.projectName}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Icon name="today" size={20} />
                        <span>{item.dateLabel}</span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartDelivery(item)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#191c18] py-2 text-xs font-medium text-white hover:bg-black transition-colors cursor-pointer"
                    >
                      <Icon
                        name="play_arrow"
                        size={20}
                        className="text-white"
                      />
                      <span>Iniciar entrega</span>
                    </button>
                  </div>
                ),
              )}
            </div>
          </div>

          {/* Coluna 2: Fazendo */}
          <div className="flex flex-col gap-3 rounded-[24px] bg-[#f0f1ed] p-4">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#54bfed]" />
                <h3 className="text-xs font-semibold text-[#191c18]">
                  Fazendo
                </h3>
                <span className="text-xs text-[#777b74]">
                  {doingList.length}
                </span>
              </div>
              <button
                type="button"
                aria-label="Nova entrega"
                onClick={() => openCreateStageDialog()}
                className="flex h-6 w-6 items-center justify-center rounded-full text-[#777b74] hover:bg-black/5 cursor-pointer"
              >
                <Icon name="add" size={20} />
              </button>
            </div>

            <div className="flex flex-col gap-2.5">
              {doingList.map((item) => (
                <div
                  key={item.stage.id}
                  onClick={() => router.push(`/projetos/${item.projectId}`)}
                  className="flex flex-col gap-3 rounded-[18px] bg-white p-4 shadow-2xs border border-black/5 cursor-pointer hover:border-black/15 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-5 w-5 shrink-0 rounded-full border border-black/15" />
                      <span className="truncate text-sm font-medium text-[#191c18]">
                        {item.stage.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Editar ${item.stage.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditStageDialog(item.stage);
                      }}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] cursor-pointer"
                    >
                      <Icon name="more_vert" size={20} />
                    </button>
                  </div>

                  {/* Barra de progresso listrada */}
                  <div className="flex items-center gap-2.5">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#f0f1ed]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(item.progress, 8)}%`,
                          ...BLUE_STRIPED_BG,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-[#191c18]">
                      {item.progress}%
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#777b74]">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f1ed] px-2.5 py-1 text-[#191c18]">
                      <Icon name={item.projectIcon} size={20} />
                      <span>{item.projectName}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Icon name="today" size={20} />
                      <span>{item.dateLabel}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Coluna 3: Feito */}
          <div className="flex flex-col gap-3 rounded-[24px] bg-[#f0f1ed] p-4">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#a5ed52]" />
                <h3 className="text-xs font-semibold text-[#191c18]">Feito</h3>
                <span className="text-xs text-[#777b74]">
                  {doneList.length}
                </span>
              </div>
              <button
                type="button"
                aria-label="Nova entrega"
                onClick={() => openCreateStageDialog()}
                className="flex h-6 w-6 items-center justify-center rounded-full text-[#777b74] hover:bg-black/5 cursor-pointer"
              >
                <Icon name="add" size={20} />
              </button>
            </div>

            <div className="flex flex-col gap-2.5">
              {(showAllDoneKanban ? doneList : doneList.slice(0, 5)).map(
                (item) => (
                  <div
                    key={item.stage.id}
                    className="flex flex-col gap-3 rounded-[18px] bg-white p-4 shadow-2xs border border-black/5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e6f4ea] text-[#35815a]">
                          <Icon name="check" size={20} />
                        </span>
                        <span className="truncate text-sm font-medium text-[#191c18]">
                          {item.stage.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`Editar ${item.stage.name}`}
                        onClick={() => openEditStageDialog(item.stage)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] cursor-pointer"
                      >
                        <Icon name="more_vert" size={20} />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#777b74]">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f1ed] px-2.5 py-1 text-[#191c18]">
                        <Icon name={item.projectIcon} size={20} />
                        <span>{item.projectName}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Icon name="today" size={20} />
                        <span>{item.dateLabel}</span>
                      </span>
                    </div>
                  </div>
                ),
              )}
              {doneList.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllDoneKanban((prev) => !prev)}
                  className="mt-1 flex items-center justify-center gap-1 py-1.5 text-xs font-medium text-[#777b74] hover:text-[#191c18] cursor-pointer"
                >
                  <span>
                    {showAllDoneKanban
                      ? "Recolher concluídas"
                      : `Ver mais ${doneList.length - 5} concluídas`}
                  </span>
                  <Icon name="expand_more" size={20} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CONTEÚDO PRINCIPAL: 3. LISTA */}
      {projects.length > 0 && viewMode === "lista" && (
        <div className="flex flex-col gap-3">
          {/* Cabeçalho das colunas */}
          <div className="grid grid-cols-12 px-4 text-[11px] font-medium text-[#777b74]">
            <div className="col-span-6">Entrega</div>
            <div className="col-span-2">Projeto</div>
            <div className="col-span-2">Progresso</div>
            <div className="col-span-2">Prazo ↓</div>
          </div>

          {/* Grupo Fazendo */}
          <div className="rounded-[22px] bg-[#f0f1ed] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-[#191c18]">
              <button
                type="button"
                onClick={() =>
                  setExpandedGroups((p) => ({ ...p, doing: !p.doing }))
                }
                className="flex items-center gap-2 cursor-pointer"
              >
                <Icon
                  name={
                    expandedGroups.doing ? "expand_more" : "chevron_right"
                  }
                  size={20}
                />
                <span className="h-2 w-2 rounded-full bg-[#54bfed]" />
                <span>Fazendo</span>
                <span className="font-normal text-[#777b74]">
                  {doingList.length}
                </span>
              </button>
              <button
                type="button"
                aria-label="Nova entrega"
                onClick={() => openCreateStageDialog()}
                className="text-[#777b74] hover:text-[#191c18] cursor-pointer"
              >
                <Icon name="add" size={20} />
              </button>
            </div>

            {expandedGroups.doing &&
              doingList.map((item) => (
                <div
                  key={item.stage.id}
                  onClick={() => openEditStageDialog(item.stage)}
                  className="grid grid-cols-12 items-center rounded-[14px] bg-white px-4 py-3 text-xs shadow-2xs cursor-pointer hover:bg-white/90"
                >
                  <div className="col-span-6 flex items-center gap-3 font-medium text-[#191c18] min-w-0 pr-2">
                    <span className="h-4 w-4 shrink-0 rounded-full border border-black/15" />
                    <span className="truncate">{item.stage.name}</span>
                  </div>
                  <div className="col-span-2 pr-2">
                    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#f0f1ed] px-2.5 py-1 text-[11px] text-[#191c18]">
                      <Icon name={item.projectIcon} size={20} />
                      <span className="truncate">{item.projectName}</span>
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center gap-2 pr-4">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#f0f1ed]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(item.progress, 8)}%`,
                          ...BLUE_STRIPED_BG,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold">
                      {item.progress}%
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center justify-between text-[#777b74]">
                    <span className="inline-flex items-center gap-1">
                      <Icon name="today" size={20} />
                      <span>{item.dateLabel}</span>
                    </span>
                    <Icon name="more_vert" size={20} />
                  </div>
                </div>
              ))}
          </div>

          {/* Grupo A fazer */}
          <div className="rounded-[22px] bg-[#f0f1ed] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-[#191c18]">
              <button
                type="button"
                onClick={() =>
                  setExpandedGroups((p) => ({ ...p, todo: !p.todo }))
                }
                className="flex items-center gap-2 cursor-pointer"
              >
                <Icon
                  name={expandedGroups.todo ? "expand_more" : "chevron_right"}
                  size={20}
                />
                <span className="h-2 w-2 rounded-full bg-[#ffd238]" />
                <span>A fazer</span>
                <span className="font-normal text-[#777b74]">
                  {todoList.length}
                </span>
              </button>
              <button
                type="button"
                aria-label="Nova entrega"
                onClick={() => openCreateStageDialog()}
                className="text-[#777b74] hover:text-[#191c18] cursor-pointer"
              >
                <Icon name="add" size={20} />
              </button>
            </div>

            {expandedGroups.todo &&
              todoList.map((item) =>
                item.status === "milestone" ? (
                  <div
                    key={item.stage.id}
                    onClick={() => openEditStageDialog(item.stage)}
                    className="grid grid-cols-12 items-center rounded-[14px] bg-[#191c18] px-4 py-3 text-xs text-white shadow-xs cursor-pointer"
                  >
                    <div className="col-span-6 flex items-center gap-3 font-medium min-w-0 pr-2">
                      <Icon name="flag" size={20} className="text-white" />
                      <span className="truncate">{item.stage.name}</span>
                      <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] shrink-0">
                        Marco
                      </span>
                    </div>
                    <div className="col-span-2 pr-2">
                      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] text-white">
                        <Icon
                          name={item.projectIcon}
                          size={20}
                          className="text-white"
                        />
                        <span className="truncate">{item.projectName}</span>
                      </span>
                    </div>
                    <div className="col-span-2 text-[11px] text-white/70">
                      Data fixa
                    </div>
                    <div className="col-span-2 flex items-center justify-between">
                      <span className="rounded-full bg-[#ffd238] px-2.5 py-0.5 text-[11px] font-semibold text-[#191c18]">
                        {item.dateLabel}
                      </span>
                      <Icon
                        name="more_vert"
                        size={20}
                        className="text-white/70"
                      />
                    </div>
                  </div>
                ) : (
                  <div
                    key={item.stage.id}
                    onClick={() => openEditStageDialog(item.stage)}
                    className="grid grid-cols-12 items-center rounded-[14px] bg-white px-4 py-3 text-xs shadow-2xs cursor-pointer hover:bg-white/90"
                  >
                    <div className="col-span-6 flex items-center gap-3 font-medium text-[#191c18] min-w-0 pr-2">
                      <span className="h-4 w-4 shrink-0 rounded-full border border-black/15" />
                      <span className="truncate">{item.stage.name}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartDelivery(item);
                        }}
                        className="rounded-full bg-[#191c18] px-2.5 py-0.5 text-[10px] text-white hover:bg-black cursor-pointer shrink-0"
                      >
                        Iniciar
                      </button>
                    </div>
                    <div className="col-span-2 pr-2">
                      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#f0f1ed] px-2.5 py-1 text-[11px] text-[#191c18]">
                        <Icon name={item.projectIcon} size={20} />
                        <span className="truncate">{item.projectName}</span>
                      </span>
                    </div>
                    <div className="col-span-2 text-[11px] text-[#777b74]">
                      Não iniciada
                    </div>
                    <div className="col-span-2 flex items-center justify-between text-[#777b74]">
                      <span className="inline-flex items-center gap-1">
                        <Icon name="today" size={20} />
                        <span>{item.dateLabel}</span>
                      </span>
                      <Icon name="more_vert" size={20} />
                    </div>
                  </div>
                ),
              )}
          </div>

          {/* Grupo Feito */}
          <div className="rounded-[22px] bg-[#f0f1ed] p-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={() =>
                setExpandedGroups((p) => ({ ...p, done: !p.done }))
              }
              className="flex items-center justify-between px-2 py-1 text-xs cursor-pointer"
            >
              <div className="flex items-center gap-2 font-semibold text-[#191c18]">
                <Icon
                  name={expandedGroups.done ? "expand_more" : "chevron_right"}
                  size={20}
                />
                <span className="h-2 w-2 rounded-full bg-[#a5ed52]" />
                <span>Feito</span>
                <span className="font-normal text-[#777b74]">
                  {doneList.length}
                </span>
              </div>
              <span className="text-[11px] text-[#777b74]">
                {expandedGroups.done
                  ? "Ocultar entregas concluídas"
                  : `Mostrar ${doneList.length} entregas concluídas`}
              </span>
            </button>

            {expandedGroups.done &&
              doneList.map((item) => (
                <div
                  key={item.stage.id}
                  onClick={() => openEditStageDialog(item.stage)}
                  className="grid grid-cols-12 items-center rounded-[14px] bg-white px-4 py-3 text-xs shadow-2xs cursor-pointer"
                >
                  <div className="col-span-6 flex items-center gap-3 font-medium text-[#191c18] min-w-0 pr-2">
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#e6f4ea] text-[#35815a]">
                      <Icon name="check" size={20} />
                    </span>
                    <span className="truncate">{item.stage.name}</span>
                  </div>
                  <div className="col-span-2 pr-2">
                    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#f0f1ed] px-2.5 py-1 text-[11px] text-[#191c18]">
                      <Icon name={item.projectIcon} size={20} />
                      <span className="truncate">{item.projectName}</span>
                    </span>
                  </div>
                  <div className="col-span-2 text-[11px] font-semibold text-[#35815a]">
                    100%
                  </div>
                  <div className="col-span-2 flex items-center justify-between text-[#777b74]">
                    <span className="inline-flex items-center gap-1">
                      <Icon name="today" size={20} />
                      <span>{item.dateLabel}</span>
                    </span>
                    <Icon name="more_vert" size={20} />
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Diálogo para Criar / Editar Entrega ou Marco */}
      <Dialog open={stageDialogOpen} onOpenChange={setStageDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSaveStage} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>
                {editingStage ? "Editar entrega" : "Nova entrega"}
              </DialogTitle>
              <DialogDescription>
                Defina o nome, se é uma entrega comum ou um marco no roadmap, e
                as datas estimadas.
              </DialogDescription>
            </DialogHeader>

            {!editingStage && projects.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#191c18]">
                  Projeto
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setStageProjectId(p.id)}
                      className={cn(
                        "rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        stageProjectId === p.id
                          ? "bg-[#191c18] text-white"
                          : "bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
                      )}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#191c18]">Tipo</span>
              <div className="flex gap-2">
                {(
                  [
                    { id: "stage", label: "Entrega", icon: "checklist" },
                    { id: "milestone", label: "Marco", icon: "flag" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStageKind(opt.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      stageKind === opt.id
                        ? "bg-[#191c18] text-white"
                        : "bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
                    )}
                  >
                    <Icon
                      name={opt.icon}
                      size={20}
                      className={
                        stageKind === opt.id ? "text-white" : "text-[#191c18]"
                      }
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="stage-name-input"
                className="text-xs font-semibold text-[#191c18]"
              >
                Nome da {stageKind === "milestone" ? "marco" : "entrega"}
              </label>
              <Input
                id="stage-name-input"
                value={stageName}
                onChange={(e) => setStageName(e.target.value)}
                placeholder={
                  stageKind === "milestone"
                    ? "Ex.: Lançamento"
                    : "Ex.: Identidade visual"
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {stageKind === "stage" && (
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="stage-start-input"
                    className="text-xs font-semibold text-[#191c18]"
                  >
                    Início estimado
                  </label>
                  <Input
                    id="stage-start-input"
                    type="date"
                    value={stageStart}
                    onChange={(e) => setStageStart(e.target.value)}
                  />
                </div>
              )}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="stage-end-input"
                  className="text-xs font-semibold text-[#191c18]"
                >
                  {stageKind === "milestone"
                    ? "Data do marco"
                    : "Prazo final"}
                </label>
                <Input
                  id="stage-end-input"
                  type="date"
                  value={stageEnd}
                  onChange={(e) => setStageEnd(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter className="flex items-center justify-between gap-2">
              {editingStage ? (
                <Button
                  type="button"
                  variant="text"
                  onClick={handleDeleteStage}
                  className="text-error mr-auto"
                >
                  Excluir
                </Button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <DialogClose render={<Button type="button" variant="text" />}>
                  Cancelar
                </DialogClose>
                <Button type="submit" disabled={stageMutation.isPending}>
                  Salvar
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Rodapé: Dica contextual e Legenda */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1 text-[11px] text-[#777b74]">
        <div className="flex items-center gap-1.5">
          <Icon name="info" size={20} className="text-[#777b74]" />
          <span>
            {viewMode === "roadmap" &&
              "Clique em uma entrega para ver as tarefas ou editar datas."}
            {viewMode === "kanban" &&
              "Clique em Iniciar entrega ou em um card para abrir seus detalhes."}
            {viewMode === "lista" &&
              "Clique no nome de um grupo para recolher ou expandir as entregas."}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#a5ed52]" />
            Feito
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#54bfed]" />
            Fazendo
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#ffd238]" />
            A fazer
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#191c18]" />
            Marco
          </span>
        </div>
      </div>
    </section>
  );
}
