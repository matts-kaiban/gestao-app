"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/m3/switch";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { toProjectIcon } from "@/components/workspace/WorkspaceWidgets";
import {
  useCategories,
  useDeleteProject,
  useUpdateProject,
} from "@/lib/data/hooks";
import type { ProjectRow, ProjectStatus } from "@/lib/data/mappers";
import type { IconName } from "@/lib/design/icons";
import { projectProgress } from "@/lib/domain/progress";
import type { DomainTask } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { SaveTemplateDialog } from "./SaveTemplateDialog";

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

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Ativo",
  paused: "Pausado",
  done: "Concluído",
  archived: "Arquivado",
};

const STATUS_TOASTS: Record<ProjectStatus, string> = {
  active: "Projeto ativo.",
  paused: "Projeto pausado.",
  done: "Projeto concluído. Ele agora fica em Encerrados.",
  archived: "Projeto arquivado. Ele agora fica em Encerrados.",
};

function isProjectStatus(value: string): value is ProjectStatus {
  return Object.hasOwn(PROJECT_STATUS_LABELS, value);
}

/** `YYYY-MM-DD` -> `dd/mm/aaaa`, sem passar por fuso. */
function formatDate(date: string): string {
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
}

type ProjectHeaderProps = { project: ProjectRow; tasks: DomainTask[] };

/** Topo da central: nome, categoria, prazo, status e a porcentagem em destaque. */
export function ProjectHeader({ project, tasks }: ProjectHeaderProps) {
  const { data: categories } = useCategories();
  const category = categories?.find((c) => c.id === project.category_id);
  const finite = tasks.filter((t) => t.recurrence === null);
  const done = finite.filter((t) => t.status === "done").length;
  const progress = projectProgress(tasks);

  return (
    <header className="flex flex-col gap-3 rounded-[30px] border border-black/5 bg-[#fafbf8] p-6 shadow-2xs">
      <Button
        variant="text"
        nativeButton={false}
        render={<Link href="/projetos" />}
        className="-ml-3 self-start text-[#777b74] hover:text-[#191c18]"
      >
        <Icon name="arrow_back" size={20} />
        Projetos
      </Button>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f0f1ed] text-[#191c18]">
              <Icon name={toProjectIcon(project.icon)} size={20} />
            </span>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#191c18] break-words">
              {project.name}
            </h1>
          </div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#777b74]">
            {category && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#f0f1ed] px-3 py-1 text-[#191c18]">
                <Icon name="label" size={20} />
                {category.name}
              </span>
            )}
            {project.deadline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#f0f1ed] px-3 py-1 text-[#191c18]">
                <Icon name="calendar_month" size={20} />
                Prazo: {formatDate(project.deadline)}
              </span>
            )}
          </p>
          <div className="flex items-center gap-1 pt-1">
            <ProjectStatusMenu project={project} />
            <ProjectMoreMenu project={project} />
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end text-right">
          <span
            data-testid="project-progress"
            className="text-3xl sm:text-4xl font-bold tracking-tight text-[#191c18]"
          >
            {progress}%
          </span>
          <span className="text-xs font-medium text-[#777b74]">
            {done} de {finite.length}{" "}
            {finite.length === 1 ? "tarefa" : "tarefas"}
          </span>
        </div>
      </div>
    </header>
  );
}

function ProjectStatusMenu({ project }: { project: ProjectRow }) {
  const update = useUpdateProject();
  const status: ProjectStatus = isProjectStatus(project.status)
    ? project.status
    : "active";

  const change = (next: ProjectStatus) => {
    if (next === status) return;
    update.mutate(
      { id: project.id, patch: { status: next } },
      {
        onSuccess: () => toast(STATUS_TOASTS[next]),
        onError: () => toast.error("Não foi possível mudar o status."),
      },
    );
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="tonal" className="self-start" />}
        aria-label={`Status do projeto: ${PROJECT_STATUS_LABELS[status]}`}
        disabled={update.isPending}
      >
        {PROJECT_STATUS_LABELS[status]}
        <Icon name="expand_more" size={20} />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuRadioGroup
          value={status}
          onValueChange={(value) => change(value as ProjectStatus)}
        >
          {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map(
            (value) => (
              <DropdownMenuRadioItem key={value} value={value} closeOnClick>
                {PROJECT_STATUS_LABELS[value]}
              </DropdownMenuRadioItem>
            ),
          )}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Menu "Mais ações do projeto": editar, salvar como modelo (IA8) e apagar. */
function ProjectMoreMenu({ project }: { project: ProjectRow }) {
  const router = useRouter();
  const { data: categories = [] } = useCategories();
  const updateProject = useUpdateProject();
  const deleteProject = useDeleteProject();

  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [name, setName] = useState(project.name);
  const [icon, setIcon] = useState<IconName>(toProjectIcon(project.icon));
  const [categoryId, setCategoryId] = useState(project.category_id ?? "");
  const [deadline, setDeadline] = useState(project.deadline ?? "");

  const openEdit = () => {
    setName(project.name);
    setIcon(toProjectIcon(project.icon));
    setCategoryId(project.category_id ?? "");
    setDeadline(project.deadline ?? "");
    setEditing(true);
  };

  const handleSaveEdit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    updateProject.mutate(
      {
        id: project.id,
        patch: {
          name: trimmed,
          icon,
          categoryId: categoryId || null,
          deadline: deadline || null,
        },
      },
      {
        onSuccess: () => {
          setEditing(false);
          toast("Projeto atualizado.");
        },
        onError: () => toast.error("Não foi possível atualizar o projeto."),
      },
    );
  };

  const handleDelete = () => {
    deleteProject.mutate(project.id, {
      onSuccess: () => {
        setConfirmDelete(false);
        toast("Projeto apagado.");
        router.push("/projetos");
      },
      onError: () => toast.error("Não foi possível apagar o projeto."),
    });
  };

  return (
    <>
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
          <Icon name="more_vert" label="Mais ações do projeto" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onClick={openEdit}>
            <Icon name="edit" />
            Editar projeto
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setSaving(true)}>
            <Icon name="bookmark_add" />
            Salvar como modelo
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setConfirmDelete(true)}
          >
            <Icon name="delete" />
            Apagar projeto
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SaveTemplateDialog
        project={project}
        open={saving}
        onOpenChange={setSaving}
      />

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          <form onSubmit={handleSaveEdit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Editar projeto</DialogTitle>
              <DialogDescription>
                Altere o nome, o ícone, a categoria ou o prazo do projeto.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="proj-header-name"
                className="text-xs font-semibold text-[#191c18]"
              >
                Nome do projeto
              </label>
              <Input
                id="proj-header-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#191c18]">Ícone</span>
              <div className="flex flex-wrap gap-1.5">
                {PROJECT_ICONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setIcon(ic)}
                    aria-label={`Ícone ${ic}`}
                    aria-pressed={icon === ic}
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full border transition-colors cursor-pointer",
                      icon === ic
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
                    onClick={() => setCategoryId("")}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      categoryId === ""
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
                      onClick={() => setCategoryId(cat.id)}
                      className={cn(
                        "rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        categoryId === cat.id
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

            <div className="flex flex-col gap-1">
              <label
                htmlFor="proj-header-deadline"
                className="text-xs font-semibold text-[#191c18]"
              >
                Prazo (opcional)
              </label>
              <Input
                id="proj-header-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>

            <DialogFooter>
              <DialogClose render={<Button type="button" variant="text" />}>
                Cancelar
              </DialogClose>
              <Button type="submit" disabled={updateProject.isPending}>
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apagar o projeto “{project.name}”?</DialogTitle>
            <DialogDescription>
              Todas as etapas, tarefas, notas e arquivos anexados a este projeto
              serão apagados permanentemente. Isso não pode ser desfeito.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="text" />}>
              Cancelar
            </DialogClose>
            <Button
              type="button"
              variant="text"
              className="text-error"
              disabled={deleteProject.isPending}
              onClick={handleDelete}
            >
              Apagar projeto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Interruptor "Não enviar para a IA" (`projects.ai_disabled`, TRD 5.4). */
export function ProjectAiToggle({ project }: { project: ProjectRow }) {
  const update = useUpdateProject();
  const labelId = useId();
  const descriptionId = useId();
  const checked = update.isPending
    ? (update.variables?.patch.aiDisabled ?? project.ai_disabled)
    : project.ai_disabled;

  return (
    <section
      aria-label="Privacidade"
      className="flex items-start justify-between gap-4 rounded-[24px] border border-black/5 bg-[#fafbf8] p-5 shadow-2xs"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span id={labelId} className="text-sm font-semibold text-[#191c18]">
          Não enviar para a IA
        </span>
        <p id={descriptionId} className="text-xs text-[#777b74]">
          Com isto ligado, nada deste projeto vai para a IA: nem para sugerir
          etapas e tarefas, nem como referência ao planejar outros projetos.
        </p>
      </div>
      <Switch
        checked={checked}
        aria-labelledby={labelId}
        aria-describedby={descriptionId}
        disabled={update.isPending}
        onCheckedChange={(next) =>
          update.mutate(
            { id: project.id, patch: { aiDisabled: next } },
            {
              onError: () =>
                toast.error("Não foi possível salvar a opção da IA."),
            },
          )
        }
      />
    </section>
  );
}
