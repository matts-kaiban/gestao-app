"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LinearProgress } from "@/components/m3/linear-progress";
import { SegmentedButton } from "@/components/m3/segmented-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { useProjects } from "@/lib/data/hooks";
import type { ProjectStatus } from "@/lib/data/mappers";
import { CLOSED_PROJECT_STATUSES } from "@/lib/data/projects";
import { PROJECT_STATUS_LABELS } from "./ProjectHeader";

type Filter = "andamento" | "encerrados";

const DEMO_PROJECTS = [
  { id: "portfolio", name: "Portfolio", progress: 67 },
  { id: "site-pessoal", name: "Site pessoal", progress: 48 },
  { id: "gestao-app", name: "Gestão App", progress: 55 },
  { id: "design-system", name: "Design System", progress: 40 },
];

const FILTER_OPTIONS = [
  { value: "andamento" as const, label: "Em andamento" },
  { value: "encerrados" as const, label: "Encerrados" },
];

/**
 * Lista de projetos: em andamento (ativos e pausados) ou encerrados
 * (concluídos e arquivados, G3), escolhido por `?filtro=encerrados`.
 */
export function ProjectList() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filter: Filter =
    searchParams.get("filtro") === "encerrados" ? "encerrados" : "andamento";
  const closed = filter === "encerrados";
  const {
    data: projects,
    isPending,
    isError,
    refetch,
  } = useProjects(closed ? { status: CLOSED_PROJECT_STATUSES } : {});
  const hasSupabaseConfig = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  const changeFilter = (next: Filter) =>
    router.replace(
      next === "encerrados" ? `${pathname}?filtro=encerrados` : pathname,
      { scroll: false },
    );

  return (
    <div className="flex flex-col gap-4">
      <SegmentedButton
        aria-label="Filtrar projetos"
        options={FILTER_OPTIONS}
        value={filter}
        onChange={changeFilter}
      />
      {!hasSupabaseConfig && !closed ? (
        <div className="flex flex-col gap-3" aria-label="Projetos de demonstração">
          <p className="text-xs font-medium text-[#777b74]">
            Prévia do workspace · conecte o Supabase para carregar seus dados
          </p>
          <ul className="flex flex-col gap-3" aria-label="Lista de projetos">
            {DEMO_PROJECTS.map((project) => (
              <li key={project.id}>
                <Card variant="outlined" className="gap-3 border-black/5 bg-[#fafbf8] px-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="min-w-0 text-title-m break-words">{project.name}</h2>
                    <span className="shrink-0 text-label-l text-[#555953]">{project.progress}%</span>
                  </div>
                  <LinearProgress
                    value={project.progress}
                    label={`Progresso de ${project.name}: ${project.progress}%`}
                  />
                </Card>
              </li>
            ))}
          </ul>
        </div>
      ) : isPending ? (
        <p role="status" className="text-body-l text-on-surface-variant">
          Carregando projetos…
        </p>
      ) : isError ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-body-l text-on-surface">
            Não foi possível carregar os projetos.
          </p>
          <Button variant="tonal" onClick={() => refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center text-on-surface-variant">
          <Icon name="folder" size={40} />
          <p className="text-title-m text-on-surface">
            {closed ? "Nenhum projeto encerrado" : "Nenhum projeto ainda"}
          </p>
          <p className="text-body-m">
            {closed
              ? "Projetos concluídos e arquivados aparecem aqui."
              : "Crie um projeto com o botão Novo projeto."}
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Lista de projetos">
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/projetos/${project.id}`}
                className="state-layer block rounded-m3-md text-on-surface"
              >
                <Card variant="outlined" className="gap-3 bg-transparent px-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="min-w-0 text-title-m break-words">
                      {project.name}
                    </h2>
                    {closed && (
                      <span className="shrink-0 text-label-m text-on-surface-variant">
                        {PROJECT_STATUS_LABELS[project.status as ProjectStatus]}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-4">
                    <LinearProgress
                      value={project.progress}
                      label={`Progresso de ${project.name}: ${project.progress}%`}
                    />
                    <span className="w-10 shrink-0 text-right text-label-l text-on-surface-variant">
                      {project.progress}%
                    </span>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
