"use client";

import { LinearProgress } from "@/components/m3/linear-progress";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { useProjects } from "@/lib/data/hooks";

// Lista mínima (Tarefa 6): nome e progresso. A central do projeto vem na Tarefa 7.
export function ProjectList() {
  const { data: projects, isPending, isError, refetch } = useProjects();

  if (isPending) {
    return (
      <p role="status" className="text-body-l text-on-surface-variant">
        Carregando projetos…
      </p>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body-l text-on-surface">
          Não foi possível carregar os projetos.
        </p>
        <Button variant="tonal" onClick={() => refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-center text-on-surface-variant">
        <Icon name="folder" size={40} />
        <p className="text-title-m text-on-surface">Nenhum projeto ainda</p>
        <p className="text-body-m">
          Use o botão Capturar para registrar uma ideia de projeto.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3" aria-label="Lista de projetos">
      {projects.map((project) => (
        <li key={project.id}>
          <Card variant="outlined" className="gap-3 px-4">
            <h2 className="text-title-m">{project.name}</h2>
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
        </li>
      ))}
    </ul>
  );
}
