import type { Metadata } from "next";
import { Suspense } from "react";
import { TodayList } from "@/components/tasks/TodayList";

export const metadata: Metadata = { title: "Hoje · Gestão App" };

export default function HojePage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
      <h1 className="text-headline-m">Hoje</h1>
      {/* O "hoje" vem do relógio do navegador: fora da pré-renderização. */}
      <Suspense
        fallback={
          <p role="status" className="text-body-l text-on-surface-variant">
            Carregando o dia…
          </p>
        }
      >
        <TodayList />
      </Suspense>
    </div>
  );
}
