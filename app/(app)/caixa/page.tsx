import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxList } from "@/components/inbox/InboxList";

export const metadata: Metadata = { title: "Caixa de entrada · Gestão App" };

export default function CaixaPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
      <h1 className="text-headline-m">Caixa de entrada</h1>
      {/* ?processar=<id> vem da URL, lido no navegador. */}
      <Suspense
        fallback={
          <p role="status" className="text-body-l text-on-surface-variant">
            Carregando a caixa de entrada…
          </p>
        }
      >
        <InboxList />
      </Suspense>
    </div>
  );
}
