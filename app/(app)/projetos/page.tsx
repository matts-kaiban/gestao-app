import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectsWorkspace } from "@/components/projects/ProjectsWorkspace";

export const metadata: Metadata = { title: "Projetos · Gestão App" };

export default function ProjetosPage() {
  return (
      <Suspense
        fallback={
          <p role="status" className="px-4 py-6 text-body-l text-on-surface-variant">Carregando projetos…</p>
        }
      >
        <ProjectsWorkspace />
      </Suspense>
  );
}
