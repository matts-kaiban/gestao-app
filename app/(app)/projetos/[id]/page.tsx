import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectHub } from "./project-hub";

export const metadata: Metadata = { title: "Projeto · Gestão App" };

// A central lê o id e a visão (?view=lista|kanban) no navegador; os dados vêm
// do TanStack Query (useProjectBundle).
export default function ProjetoPage() {
  return (
    <div className="flex w-full flex-col gap-6 pb-8">
      <Suspense
        fallback={
          <p role="status" className="text-body-l text-on-surface-variant">
            Carregando projeto…
          </p>
        }
      >
        <ProjectHub />
      </Suspense>
    </div>
  );
}
