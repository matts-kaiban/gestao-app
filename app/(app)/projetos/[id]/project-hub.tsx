"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { SegmentedButton } from "@/components/m3/segmented-button";
import {
  ProjectAiToggle,
  ProjectHeader,
} from "@/components/projects/ProjectHeader";
import { ProjectLinks } from "@/components/projects/ProjectLinks";
import { ResumeCard } from "@/components/projects/ResumeCard";
import { StageList } from "@/components/projects/StageList";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useProjectBundle } from "@/lib/data/hooks";

type View = "lista" | "kanban";

const VIEW_OPTIONS = [
  { value: "lista" as const, label: "Lista", icon: "list" as const },
  { value: "kanban" as const, label: "Kanban", icon: "view_kanban" as const },
];

/** Central do projeto: cabeçalho, "Onde você parou", etapas (lista | kanban), links e IA. */
export function ProjectHub() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const view: View = searchParams.get("view") === "kanban" ? "kanban" : "lista";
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
    router.replace(
      next === "kanban" ? `/projetos/${id}?view=kanban` : `/projetos/${id}`,
      { scroll: false },
    );

  return (
    <>
      <ProjectHeader project={data.project} tasks={data.tasks} />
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
        {view === "lista" ? (
          <StageList projectId={id} stages={data.stages} tasks={data.tasks} />
        ) : (
          // A Tarefa 8 troca este aviso pelo <Kanban>.
          <div className="flex flex-col items-center gap-2 rounded-m3-md bg-surface-container-low px-4 py-10 text-center text-on-surface-variant">
            <Icon name="view_kanban" size={40} />
            <p className="text-title-m text-on-surface">
              O kanban chega em breve
            </p>
            <p className="text-body-m">
              Por enquanto, use a Lista para organizar as etapas e tarefas.
            </p>
          </div>
        )}
      </section>

      <ProjectLinks projectId={id} links={data.links} />
      <ProjectAiToggle project={data.project} />
    </>
  );
}
