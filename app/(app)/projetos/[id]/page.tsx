import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectHub } from "./project-hub";

export const metadata: Metadata = { title: "Projeto · Gestão App" };

// A central lê o id e a visão (?view=lista|kanban) no navegador; os dados vêm
// do TanStack Query (useProjectBundle).
export default function ProjetoPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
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
