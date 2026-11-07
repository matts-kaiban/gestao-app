import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AiUsage } from "@/components/settings/AiUsage";
import { Categories } from "@/components/settings/Categories";
import { ExportAll } from "@/components/settings/ExportAll";
import { SessionInfo } from "@/components/settings/SessionInfo";
import { StorageUsage } from "@/components/settings/StorageUsage";

export const metadata: Metadata = { title: "Configurações · Gestão App" };

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-m3-lg bg-surface-container-low p-4 sm:p-6"
    >
      <h2 id={id} className="text-title-l">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function ConfiguracoesPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
      <h1 className="text-headline-m">Configurações</h1>
      <Section id="categorias" title="Categorias">
        <Categories />
      </Section>
      <Section id="ia" title="IA">
        <AiUsage />
      </Section>
      <Section id="armazenamento" title="Armazenamento">
        <StorageUsage />
      </Section>
      <Section id="exportar" title="Exportar">
        <ExportAll />
      </Section>
      <Section id="sessao" title="Sessão">
        <SessionInfo />
      </Section>
    </div>
  );
}
