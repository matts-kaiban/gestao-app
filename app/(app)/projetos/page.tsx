import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkspaceBoard } from "@/components/workspace/WorkspaceBoard";
import { WorkspaceWidgets } from "@/components/workspace/WorkspaceWidgets";

export const metadata: Metadata = { title: "Workspace · Gestão App" };

export default function ProjetosPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className="text-body-l text-on-surface-variant">
          Carregando workspace…
        </p>
      }
    >
      <div className="flex flex-col lg:flex-row items-start gap-6 w-full">
        {/* Coluna Esquerda: Widgets do Figma (Foco da semana + Projetos ativos) */}
        <WorkspaceWidgets />

        {/* Coluna Direita: Quadro Principal do Workspace (Roadmap / Kanban / Lista) */}
        <WorkspaceBoard />
      </div>
    </Suspense>
  );
}
