"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { SegmentedButton } from "@/components/m3/segmented-button";
import {
  ProjectAiToggle,
  ProjectHeader,
} from "@/components/projects/ProjectHeader";
import { ProjectKanban } from "@/components/projects/ProjectKanban";
import { ProjectRoadmap } from "@/components/projects/ProjectRoadmap";
import { ProjectLinks } from "@/components/projects/ProjectLinks";
import { ResumeCard } from "@/components/projects/ResumeCard";
import { StageList } from "@/components/projects/StageList";
import { MissingNoteBanner } from "@/components/session/MissingNoteBanner";
import { Button } from "@/components/ui/button";
import { useProjectBundle } from "@/lib/data/hooks";

type View = "roadmap" | "kanban" | "lista";

const VIEW_OPTIONS = [
  { value: "lista" as const, label: "Lista", icon: "list" as const },
  { value: "kanban" as const, label: "Kanban", icon: "view_kanban" as const },
  { value: "roadmap" as const, label: "Roadmap", icon: "timeline" as const },
];

/** Central do projeto: cabeçalho, "Onde você parou", etapas (lista | kanban | roadmap), links e IA. */
export function ProjectHub() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const requestedView = searchParams.get("view");
  const view: View =
    requestedView === "kanban" || requestedView === "roadmap"
      ? requestedView
      : "lista";
  const { data, isPending, isError, refetch } = useProjectBundle(id);

  if (isPending) {
    return (
      <p role="status" className="text-body-l text-on-surface-variant">
        Carregando projeto…
      </p>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body-l text-on-surface">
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
            Voltar para Projetos
          </Button>
        </div>
      </div>
    );
  }

  const changeView = (next: View) =>
    router.replace(`/projetos/${id}?view=${next}`, { scroll: false });

  return (
    <>
      <ProjectHeader project={data.project} tasks={data.tasks} />
      <MissingNoteBanner projectId={id} />
      <ResumeCard projectId={id} />

      <section aria-labelledby="stages-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="stages-title" className="text-title-l">
            Etapas
          </h2>
          <SegmentedButton
            aria-label="Visualização das tarefas"
            options={VIEW_OPTIONS}
            value={view}
            onChange={changeView}
          />
        </div>
        {view === "roadmap" ? (
          <ProjectRoadmap stages={data.stages} tasks={data.tasks} />
        ) : view === "lista" ? (
          <StageList
            projectId={id}
            stages={data.stages}
            tasks={data.tasks}
            aiEnabled={!data.project.ai_disabled}
          />
        ) : (
          <ProjectKanban projectId={id} stages={data.stages} />
        )}
      </section>

      <ProjectLinks projectId={id} links={data.links} />
      <ProjectAiToggle project={data.project} />
    </>
  );
}
