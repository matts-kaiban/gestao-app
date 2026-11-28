"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CaptureDialog } from "@/components/inbox/CaptureDialog";
import { NewTaskDialog } from "@/components/projects/NewTaskDialog";
import { NotesDiary } from "@/components/projects/NotesDiary";
import {
  ProjectAiToggle,
  ProjectHeader,
} from "@/components/projects/ProjectHeader";
import { ProjectLinks } from "@/components/projects/ProjectLinks";
import {
  ProjectStagesPanel,
  type ProjectView,
} from "@/components/projects/ProjectStagesPanel";
import { ProjectProgressCard } from "@/components/projects/ProjectSummary";
import { ResumeCard } from "@/components/projects/ResumeCard";
import { MissingNoteBanner } from "@/components/session/MissingNoteBanner";
import { Button } from "@/components/ui/button";
import { useProjectBundle } from "@/lib/data/hooks";
import { queryKeys } from "@/lib/data/query-keys";

/**
 * Central do projeto (Figma "Gestão App — Projeto — Detalhes"): título e
 * ações; à esquerda "Onde você parou", Progresso, Diário de notas, Links de
 * apoio e "Não enviar para a IA"; à direita o painel de etapas (lista | kanban,
 * e a linha do tempo pelo menu ⋮). No celular a coluna da esquerda vem antes.
 */
export function ProjectHub() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [captureOpen, setCaptureOpen] = useState(false);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const requestedView = searchParams.get("view");
  const view: ProjectView =
    requestedView === "kanban" || requestedView === "roadmap"
      ? requestedView
      : "lista";
  const { data, isPending, isError, refetch } = useProjectBundle(id);

  if (isPending) {
    return (
      <p role="status" className="text-sm text-[#777b74]">
        Carregando projeto…
      </p>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-base text-[#171916]">
          Não foi possível abrir este projeto.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="tonal" onClick={() => refetch()}>
            Tentar de novo
          </Button>
          <Button
            variant="text"
            nativeButton={false}
            render={<Link href="/projetos" />}
          >
            Voltar para o Workspace
          </Button>
        </div>
      </div>
    );
  }

  const changeView = (next: ProjectView) =>
    router.replace(`/projetos/${id}?view=${next}`, { scroll: false });

  return (
    <>
      <ProjectHeader
        project={data.project}
        onCapture={() => setCaptureOpen(true)}
        onNewTask={() => setNewTaskOpen(true)}
        onShowRoadmap={() => changeView("roadmap")}
      />
      <MissingNoteBanner projectId={id} />

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <aside
          aria-label="Resumo do projeto"
          className="flex w-full min-w-0 flex-col gap-6 lg:w-[332px] lg:shrink-0"
        >
          <ResumeCard projectId={id} />
          <ProjectProgressCard
            project={data.project}
            stages={data.stages}
            tasks={data.tasks}
          />
          <NotesDiary projectId={id} />
          <ProjectLinks projectId={id} links={data.links} />
          <ProjectAiToggle project={data.project} />
        </aside>

        <ProjectStagesPanel
          projectId={id}
          data={data}
          view={view}
          onViewChange={changeView}
        />
      </div>

      <NewTaskDialog
        projectId={id}
        stages={data.stages}
        tasks={data.tasks}
        open={newTaskOpen}
        onOpenChange={setNewTaskOpen}
      />
      <CaptureDialog
        open={captureOpen}
        onOpenChange={setCaptureOpen}
        onSaved={() => {
          setCaptureOpen(false);
          toast("Ideia salva na caixa de entrada");
          void queryClient.invalidateQueries({ queryKey: queryKeys.inbox.all });
        }}
      />
    </>
  );
}
