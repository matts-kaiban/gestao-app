import type { Metadata } from "next";
import { Suspense } from "react";
import { NewProjectDialog } from "@/components/projects/NewProjectDialog";
import { ProjectList } from "@/components/projects/project-list";

export const metadata: Metadata = { title: "Projetos · Gestão App" };

export default function ProjetosPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-headline-m">Projetos</h1>
        <NewProjectDialog />
      </div>
      {/* O filtro vem da URL (?filtro=encerrados), lido no navegador. */}
      <Suspense
        fallback={
          <p role="status" className="text-body-l text-on-surface-variant">
            Carregando projetos…
          </p>
        }
      >
        <ProjectList />
      </Suspense>
    </div>
  );
}
