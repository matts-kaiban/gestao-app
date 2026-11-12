import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsBoard } from "@/components/settings/SettingsBoard";

export const metadata: Metadata = { title: "Configurações · Gestão App" };

export default function ConfiguracoesPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className="text-body-l text-on-surface-variant">
          Carregando configurações…
        </p>
      }
    >
      <SettingsBoard />
    </Suspense>
  );
}
