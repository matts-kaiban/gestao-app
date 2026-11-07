"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/m3/switch";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { useCategories, useUpdateProject } from "@/lib/data/hooks";
import type { ProjectRow, ProjectStatus } from "@/lib/data/mappers";
import { projectProgress } from "@/lib/domain/progress";
import type { DomainTask } from "@/lib/domain/types";
import { SaveTemplateDialog } from "./SaveTemplateDialog";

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
    <header className="flex flex-col gap-3">
      <Button
        variant="text"
        nativeButton={false}
        render={<Link href="/projetos" />}
        className="-ml-3 self-start"
      >
        <Icon name="arrow_back" size={20} />
        Projetos
      </Button>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-headline-m break-words">{project.name}</h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-m text-on-surface-variant">
            {category && (
              <span className="inline-flex items-center gap-1">
                <Icon name="label" size={20} />
                {category.name}
              </span>
            )}
            {project.deadline && (
              <span className="inline-flex items-center gap-1">
                <Icon name="calendar_month" size={20} />
                Prazo: {formatDate(project.deadline)}
              </span>
            )}
          </p>
          <div className="flex items-center gap-1">
            <ProjectStatusMenu project={project} />
            <ProjectMoreMenu project={project} />
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end text-right">
          <span
            data-testid="project-progress"
            className="text-display-s text-primary"
          >
            {progress}%
          </span>
          <span className="text-body-s text-on-surface-variant">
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

/** Menu "Mais ações do projeto": por ora, "Salvar como modelo" (IA8). */
function ProjectMoreMenu({ project }: { project: ProjectRow }) {
  const [saving, setSaving] = useState(false);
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
          <DropdownMenuItem onClick={() => setSaving(true)}>
            <Icon name="bookmark_add" />
            Salvar como modelo
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <SaveTemplateDialog
        project={project}
        open={saving}
        onOpenChange={setSaving}
      />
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
      className="flex items-start justify-between gap-4 rounded-m3-md border border-outline-variant p-4"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span id={labelId} className="text-title-s">
          Não enviar para a IA
        </span>
        <p id={descriptionId} className="text-body-m text-on-surface-variant">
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
