"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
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

/** Cor da bolinha e do texto do chip de status (Figma: "Ativo" em verde). */
const STATUS_STYLES: Record<ProjectStatus, { dot: string; text: string }> = {
  active: { dot: "bg-[#a5ed52]", text: "text-[#314714]" },
  paused: { dot: "bg-[#ffd238]", text: "text-[#7a5c00]" },
  done: { dot: "bg-[#54bfed]", text: "text-[#171916]" },
  archived: { dot: "bg-[#c9cec3]", text: "text-[#777b74]" },
};

function isProjectStatus(value: string): value is ProjectStatus {
  return Object.hasOwn(PROJECT_STATUS_LABELS, value);
}

type ProjectHeaderProps = {
  project: ProjectRow;
  /** "Capturar": abre a captura rápida para a caixa de entrada. */
  onCapture: () => void;
  /** "Nova tarefa": abre o diálogo de nova tarefa do projeto. */
  onNewTask: () => void;
  /** Item "Linha do tempo" do menu ⋮ (a visão Roadmap do projeto). */
  onShowRoadmap: () => void;
};

/**
 * Título da central (Figma "Título e ações"): nome em Inter 42, chip de status
 * (abre o menu de status) e, à direita, Capturar, Nova tarefa e o menu ⋮.
 */
export function ProjectHeader({
  project,
  onCapture,
  onNewTask,
  onShowRoadmap,
}: ProjectHeaderProps) {
  return (
    <header className="flex flex-col gap-4 py-1 sm:py-3 md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
        <h1 className="min-w-0 font-title text-[32px] leading-[1.2] font-normal tracking-[-0.04em] break-words text-[#171916] sm:text-[42px]">
          {project.name}
        </h1>
        <ProjectStatusMenu project={project} />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onCapture}
          className="flex h-11 cursor-pointer items-center gap-2 rounded-full bg-[#f0f1ed] px-[18px] text-sm font-medium text-[#171916] transition-colors hover:bg-[#e2e5de]"
        >
          <Icon name="add" size={20} className="text-[18px]!" />
          Capturar
        </button>
        <button
          type="button"
          onClick={onNewTask}
          className="flex h-11 cursor-pointer items-center gap-2 rounded-full bg-[#171916] px-[18px] text-sm font-medium text-white transition-colors hover:bg-black"
        >
          <Icon name="add" size={20} className="text-[18px]!" />
          Nova tarefa
        </button>
        <ProjectMoreMenu project={project} onShowRoadmap={onShowRoadmap} />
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
        aria-label={`Status do projeto: ${PROJECT_STATUS_LABELS[status]}`}
        disabled={update.isPending}
        className={cn(
          "flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white px-3 text-xs font-medium transition-colors hover:bg-[#fafbf8] disabled:cursor-default disabled:opacity-60",
          STATUS_STYLES[status].text,
        )}
      >
        <span
          aria-hidden
          className={cn("size-1.5 rounded-full", STATUS_STYLES[status].dot)}
        />
        {PROJECT_STATUS_LABELS[status]}
        <Icon
          name="expand_more"
          size={20}
          className="text-[14px]! text-[#171916]"
        />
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

/**
 * Menu "Mais ações do projeto": editar (nome, ícone, categoria e prazo), ver a
 * linha do tempo, salvar como modelo (IA8) e apagar.
 */
function ProjectMoreMenu({
  project,
  onShowRoadmap,
}: {
  project: ProjectRow;
  onShowRoadmap: () => void;
}) {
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
        <DropdownMenuTrigger className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#171916] transition-colors hover:bg-[#fafbf8]">
          <Icon name="more_vert" size={20} label="Mais ações do projeto" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={openEdit}>
            <Icon name="edit" />
            Editar projeto
          </DropdownMenuItem>
          <DropdownMenuItem onClick={openEdit}>
            <Icon name="calendar_today" />
            {project.deadline ? "Mudar prazo" : "Definir prazo"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onShowRoadmap}>
            <Icon name="timeline" />
            Linha do tempo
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
      className="flex items-center gap-5 rounded-[30px] bg-[#fafbf8] p-[26px]"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span id={labelId} className="text-sm font-medium text-[#171916]">
          Não enviar para a IA
        </span>
        <p id={descriptionId} className="text-xs leading-[1.5] text-[#777b74]">
          Nada deste projeto vai para a IA: nem sugestões de etapas, nem
          referência para outros projetos.
        </p>
      </div>
      <SwitchPrimitive.Root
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
        className="group inline-flex h-[26px] w-11 shrink-0 cursor-pointer items-center rounded-full bg-[#e2e5de] p-1 transition-colors data-checked:bg-[#171916] data-disabled:cursor-default data-disabled:opacity-60"
      >
        <SwitchPrimitive.Thumb className="block size-[18px] rounded-full bg-white shadow-2xs transition-transform group-data-checked:translate-x-[18px]" />
      </SwitchPrimitive.Root>
    </section>
  );
}
