"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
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
import {
  useCategories,
  useDeleteProject,
  useUpdateProject,
  useWeeklyFocusMutation,
  useWorkspaceData,
} from "@/lib/data/hooks";
import type { ProjectRow, ProjectStatus } from "@/lib/data/mappers";
import { ICON_NAMES, type IconName } from "@/lib/design/icons";
import { shortDate, todayInSaoPaulo, weekRange } from "@/lib/domain/dates";
import { cn } from "@/lib/utils";

const VALID_ICONS = new Set<string>(ICON_NAMES);
const PROJECT_ICONS: IconName[] = [
  "work",
  "language",
  "dashboard",
  "widgets",
  "school",
  "folder",
  "checklist",
  "edit_note",
];
const STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: "active", label: "Ativo" },
  { value: "paused", label: "Pausado" },
  { value: "done", label: "Concluído" },
  { value: "archived", label: "Arquivado" },
];

export function toProjectIcon(icon: string | null | undefined): IconName {
  if (icon && VALID_ICONS.has(icon)) return icon as IconName;
  return "work";
}

function formatUpdatedAt(iso: string, today: string): string {
  const dateOnly = todayInSaoPaulo(new Date(iso));
  if (dateOnly === today) return "Atualizado hoje";
  return `Atualizado em ${shortDate(dateOnly).replace(".", "")}`;
}

export function WorkspaceWidgets() {
  const today = useToday();
  const weekStart = weekRange(today).start;
  const { data } = useWorkspaceData(weekStart);
  const { data: categories = [] } = useCategories();
  const saveFocus = useWeeklyFocusMutation();
  const updateProject = useUpdateProject();
  const deleteProject = useDeleteProject();

  const projects = data?.projects ?? [];
  const stages = data?.stages ?? [];
  const weeklyFocus = data?.weeklyFocus ?? null;

  const [editingProject, setEditingProject] = useState<ProjectRow | null>(null);
  const [projName, setProjName] = useState("");
  const [projIcon, setProjIcon] = useState<IconName>("work");
  const [projCategoryId, setProjCategoryId] = useState<string>("");
  const [projDeadline, setProjDeadline] = useState<string>("");
  const [projStatus, setProjStatus] = useState<ProjectStatus>("active");

  const openEditProject = (project: ProjectRow) => {
    setEditingProject(project);
    setProjName(project.name);
    setProjIcon(toProjectIcon(project.icon));
    setProjCategoryId(project.category_id ?? "");
    setProjDeadline(project.deadline ?? "");
    setProjStatus((project.status as ProjectStatus) || "active");
  };

  const handleSaveProject = (e: FormEvent) => {
    e.preventDefault();
    if (!editingProject) return;
    const trimmed = projName.trim();
    if (!trimmed) return;
    updateProject.mutate(
      {
        id: editingProject.id,
        patch: {
          name: trimmed,
          icon: projIcon,
          categoryId: projCategoryId || null,
          deadline: projDeadline || null,
          status: projStatus,
        },
      },
      {
        onSuccess: () => {
          setEditingProject(null);
          toast("Projeto atualizado");
        },
        onError: () => toast.error("Não foi possível atualizar o projeto."),
      },
    );
  };

  const handleDeleteProject = () => {
    if (!editingProject) return;
    deleteProject.mutate(editingProject.id, {
      onSuccess: () => {
        setEditingProject(null);
        toast("Projeto apagado");
      },
      onError: () => toast.error("Não foi possível apagar o projeto."),
    });
  };

  // Resolve o projeto e a etapa em foco na semana (ou o primeiro projeto ativo como padrão)
  const focusedProject =
    projects.find((p) => p.id === weeklyFocus?.projectId) ?? projects[0] ?? null;
  const focusedProjectStages = focusedProject
    ? stages.filter((s) => s.project_id === focusedProject.id)
    : [];
  const focusedStage =
    (weeklyFocus?.stageId
      ? focusedProjectStages.find((s) => s.id === weeklyFocus.stageId)
      : null) ??
    focusedProjectStages[0] ??
    null;

  const [focusDialogOpen, setFocusDialogOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [selectedStageId, setSelectedStageId] = useState<string>("");

  const openFocusDialog = () => {
    const initialProjId = focusedProject?.id ?? projects[0]?.id ?? "";
    const initialStages = stages.filter((s) => s.project_id === initialProjId);
    const initialStageId =
      (initialProjId === focusedProject?.id ? focusedStage?.id : null) ??
      initialStages[0]?.id ??
      "";
    setSelectedProjectId(initialProjId);
    setSelectedStageId(initialStageId);
    setFocusDialogOpen(true);
  };

  const handleProjectSelect = (projId: string) => {
    setSelectedProjectId(projId);
    const projStages = stages.filter((s) => s.project_id === projId);
    setSelectedStageId(projStages[0]?.id ?? "");
  };

  const handleSaveFocus = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    saveFocus.mutate(
      {
        weekStart,
        projectId: selectedProjectId,
        stageId: selectedStageId || null,
      },
      {
        onSuccess: () => {
          setFocusDialogOpen(false);
          toast("Foco da semana atualizado");
        },
        onError: () => toast.error("Não foi possível atualizar o foco da semana."),
      },
    );
  };

  const candidateStages = stages.filter(
    (s) => s.project_id === selectedProjectId,
  );

  return (
    <aside className="flex w-full flex-col gap-6 lg:w-[320px] shrink-0">
      {/* 1. Card Foco da semana (Próximo marco com gradiente dinâmico do Figma) */}
      <div className="relative flex flex-col justify-between overflow-hidden rounded-[30px] bg-gradient-to-br from-[#54bfed] to-[#ffd238] p-[26px] shadow-sm text-[#262626] min-h-[170px]">
        {/* Cabeçalho do Card */}
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold tracking-tight text-[#262626]">
            Foco da semana
          </span>
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 backdrop-blur-xs text-[#262626]">
            <Icon name="star" size={20} />
          </div>
        </div>

        {/* Informação do Marco / Projeto em foco */}
        <div className="my-3 flex flex-col gap-1">
          <span className="text-xs font-medium text-[#262626]/80 tracking-wide">
            {focusedProject ? focusedProject.name : "Sem projeto em foco"}
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-[#262626] leading-tight">
            {focusedStage
              ? focusedStage.name
              : focusedProject
                ? focusedProject.name
                : "Defina seu foco"}
          </h2>
        </div>

        {/* Botão de Trocar Foco */}
        <button
          type="button"
          disabled={projects.length === 0}
          onClick={openFocusDialog}
          className="flex items-center gap-2 self-start rounded-full bg-[#262626] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-black transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Icon name="swap_horiz" size={20} className="text-white" />
          <span>Mudar foco</span>
        </button>
      </div>

      {/* Diálogo para trocar o foco da semana */}
      <Dialog open={focusDialogOpen} onOpenChange={setFocusDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSaveFocus} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Mudar foco da semana</DialogTitle>
              <DialogDescription>
                Escolha o projeto e a entrega principal em que você quer focar
                nesta semana.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-[#191c18]">
                Projeto
              </span>
              <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto">
                {projects.map((p) => {
                  const active = selectedProjectId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleProjectSelect(p.id)}
                      className={cn(
                        "flex items-center justify-between rounded-[14px] px-3.5 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer",
                        active
                          ? "bg-[#191c18] text-white"
                          : "bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
                      )}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Icon
                          name={toProjectIcon(p.icon)}
                          size={20}
                          className={active ? "text-white" : "text-[#191c18]"}
                        />
                        <span className="truncate">{p.name}</span>
                      </span>
                      {active && (
                        <Icon name="check" size={20} className="text-white" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {candidateStages.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-[#191c18]">
                  Entrega ou marco (opcional)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedStageId("")}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      selectedStageId === ""
                        ? "bg-[#191c18] text-white"
                        : "bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
                    )}
                  >
                    Projeto inteiro
                  </button>
                  {candidateStages.map((s) => {
                    const active = selectedStageId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedStageId(s.id)}
                        className={cn(
                          "rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                          active
                            ? "bg-[#191c18] text-white"
                            : "bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
                        )}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <DialogFooter>
              <DialogClose render={<Button type="button" variant="text" />}>
                Cancelar
              </DialogClose>
              <Button type="submit" disabled={saveFocus.isPending}>
                Salvar foco
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 2. Card Projetos (Lista com barras de progresso multicoloridas do Figma) */}
      <div className="flex flex-col gap-4.5 rounded-[30px] border border-black/5 bg-[#fafbf8] p-[26px] shadow-xs">
        {/* Cabeçalho da Seção de Projetos */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold tracking-tight text-[#171916]">
              Projetos
            </h2>
            <span className="rounded-full bg-[#f0f1ed] px-2 py-0.5 text-xs font-medium text-[#777b74]">
              {projects.length} {projects.length === 1 ? "ativo" : "ativos"}
            </span>
          </div>
          <Icon name="folder_copy" size={20} className="text-[#777b74]" />
        </div>

        {/* Lista de Projetos */}
        {projects.length > 0 ? (
          <div className="flex flex-col gap-2.5">
            {projects.map((project) => {
              const icon = toProjectIcon(project.icon);
              const { progress, segments } = project;
              const isFocused = focusedProject?.id === project.id;
              return (
                <div
                  key={project.id}
                  className={cn(
                    "group relative flex flex-col gap-3 rounded-[18px] bg-white p-3.5 shadow-xs border transition-all",
                    isFocused
                      ? "border-[#191c18]/25"
                      : "border-black/5 hover:border-black/15",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/projetos/${project.id}`}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f0f1ed] text-[#171916] group-hover:scale-105 transition-transform">
                        <Icon name={icon} size={20} />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <h3 className="truncate text-sm font-semibold text-[#171916] group-hover:text-black">
                          {project.name}
                        </h3>
                        <span className="text-[11px] text-[#777b74]">
                          {formatUpdatedAt(project.updated_at, today)}
                        </span>
                      </div>
                    </Link>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-sm font-bold text-[#171916]">
                        {progress}%
                      </span>
                      <button
                        type="button"
                        aria-label={`Editar projeto ${project.name}`}
                        onClick={() => openEditProject(project)}
                        className="flex h-7 w-7 items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] hover:text-[#171916] cursor-pointer"
                      >
                        <Icon name="more_vert" size={20} />
                      </button>
                    </div>
                  </div>

                  {/* Barra de Progresso Segmentada */}
                  <Link href={`/projetos/${project.id}`} className="block">
                    <div
                      role="progressbar"
                      aria-label={`Progresso de ${project.name}: ${progress}%`}
                      aria-valuenow={progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#f0f1ed]"
                    >
                      {segments.done > 0 && (
                        <div
                          style={{ width: `${segments.done}%` }}
                          className="bg-[#a5ed52] transition-all"
                          title="Concluído"
                        />
                      )}
                      {segments.inProgress > 0 && (
                        <div
                          style={{ width: `${segments.inProgress}%` }}
                          className="bg-[#54bfed] transition-all"
                          title="Em andamento"
                        />
                      )}
                      {segments.todo > 0 && (
                        <div
                          style={{ width: `${segments.todo}%` }}
                          className="bg-[#ffd238] transition-all"
                          title="A fazer"
                        />
                      )}
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="rounded-[18px] bg-white p-4 text-center text-xs text-[#777b74] border border-black/5">
            Nenhum projeto ativo ainda. Crie um projeto abaixo para acompanhar
            suas entregas.
          </p>
        )}

        {/* Botão + Adicionar Projeto */}
        <NewProjectDialog
          trigger={
            <span className="flex w-full items-center justify-center gap-2 rounded-full bg-[#f0f1ed] py-2.5 px-4 text-sm font-semibold text-[#171916] hover:bg-[#e4e6e0] transition-colors cursor-pointer shadow-xs">
              <Icon name="add" size={20} />
              <span>Adicionar projeto</span>
            </span>
          }
        />
      </div>

      {/* Diálogo para Editar / Mover / Apagar Projeto */}
      <Dialog
        open={editingProject !== null}
        onOpenChange={(open) => {
          if (!open) setEditingProject(null);
        }}
      >
        <DialogContent>
          <form onSubmit={handleSaveProject} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Editar projeto</DialogTitle>
              <DialogDescription>
                Altere o nome, o ícone, a categoria, o prazo ou o status do
                projeto.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="edit-proj-name"
                className="text-xs font-semibold text-[#191c18]"
              >
                Nome do projeto
              </label>
              <Input
                id="edit-proj-name"
                value={projName}
                onChange={(e) => setProjName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#191c18]">Ícone</span>
              <div className="flex flex-wrap gap-1.5">
                {PROJECT_ICONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setProjIcon(ic)}
                    aria-label={`Ícone ${ic}`}
                    aria-pressed={projIcon === ic}
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full border transition-colors cursor-pointer",
                      projIcon === ic
                        ? "border-[#191c18] bg-[#191c18] text-white"
                        : "border-black/10 bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
                    )}
                  >
                    <Icon name={ic} size={20} />
                  </button>
                ))}
              </div>
            </div>

            {categories.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#191c18]">
                  Categoria
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setProjCategoryId("")}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      projCategoryId === ""
                        ? "bg-[#191c18] text-white"
                        : "bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
                    )}
                  >
                    Sem categoria
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setProjCategoryId(cat.id)}
                      className={cn(
                        "rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        projCategoryId === cat.id
                          ? "bg-[#191c18] text-white"
                          : "bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
                      )}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#191c18]">
                Status
              </span>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setProjStatus(opt.value)}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      projStatus === opt.value
                        ? "bg-[#191c18] text-white"
                        : "bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="edit-proj-deadline"
                className="text-xs font-semibold text-[#191c18]"
              >
                Prazo (opcional)
              </label>
              <Input
                id="edit-proj-deadline"
                type="date"
                value={projDeadline}
                onChange={(e) => setProjDeadline(e.target.value)}
              />
            </div>

            <DialogFooter className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="text"
                onClick={handleDeleteProject}
                disabled={deleteProject.isPending}
                className="text-error mr-auto"
              >
                Apagar projeto
              </Button>
              <div className="flex items-center gap-2">
                <DialogClose render={<Button type="button" variant="text" />}>
                  Cancelar
                </DialogClose>
                <Button type="submit" disabled={updateProject.isPending}>
                  Salvar
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </aside>
  );
}
