import type { Metadata } from "next";
import { Suspense } from "react";
import { TodayList } from "@/components/tasks/TodayList";
import { TodayWidgets } from "@/components/tasks/TodayWidgets";

export const metadata: Metadata = { title: "Hoje · Gestão App" };

export default function HojePage() {
  return (
    <Suspense
      fallback={
        <p role="status" className="text-body-l text-on-surface-variant">
          Carregando o dia…
        </p>
      }
    >
      <div className="flex flex-col lg:flex-row items-start gap-6 w-full">
        {/* Coluna Esquerda: Foco agora, Seu dia e Rotinas */}
        <TodayWidgets />

        {/* Coluna Direita: Avançar nos projetos e Concluído hoje */}
        <TodayList />
      </div>
    </Suspense>
  );
}
