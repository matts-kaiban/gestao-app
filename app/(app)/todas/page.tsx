import type { Metadata } from "next";
import { Suspense } from "react";
import { AllTasksList } from "@/components/tasks/AllTasksList";

export const metadata: Metadata = { title: "Todas as tarefas · Gestão App" };

export default function TodasPage() {
  return (
    <div className="flex w-full flex-col gap-6 pb-8">
      {/* O "hoje" vem do relógio do navegador: fora da pré-renderização. */}
      <Suspense
        fallback={
          <p role="status" className="text-body-l text-on-surface-variant">
            Carregando tarefas…
          </p>
        }
      >
        <AllTasksList />
      </Suspense>
    </div>
  );
}
