import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxList } from "@/components/inbox/InboxList";
import { InboxWidgets } from "@/components/inbox/InboxWidgets";

export const metadata: Metadata = { title: "Caixa de entrada · Gestão App" };

export default function CaixaPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className="text-body-l text-on-surface-variant">
          Carregando a caixa de entrada…
        </p>
      }
    >
      <div className="flex flex-col lg:flex-row items-start gap-6 w-full">
        {/* Coluna Esquerda: Captura rápida + Resumo */}
        <InboxWidgets />

        {/* Coluna Direita: Lista de Itens e Processamento com IA */}
        <InboxList />
      </div>
    </Suspense>
  );
}
