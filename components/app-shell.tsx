"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Suspense, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AppHeader } from "@/components/header/AppHeader";
import { CaptureDialog } from "@/components/inbox/CaptureDialog";
import { Fab } from "@/components/m3/fab";
import { NavigationBar } from "@/components/m3/navigation-bar";
import type { NavItem } from "@/components/m3/navigation-items";
import { NavigationRail } from "@/components/m3/navigation-rail";
import { queryKeys } from "@/lib/data/query-keys";

export const APP_NAV_ITEMS: NavItem[] = [
  { href: "/projetos", icon: "folder", label: "Workspace" },
  { href: "/caixa", icon: "inbox", label: "Caixa" },
  { href: "/hoje", icon: "today", label: "Hoje" },
  { href: "/todas", icon: "checklist", label: "Todas" },
  { href: "/configuracoes", icon: "settings", label: "Configurações" },
];

// Shell do app autenticado (Novo Design Figma):
// Navigation rail de 88px no desktop, fundo suave #f0f1ed,
// cabeçalho superior unificado com busca, notificações e ações.
export function AppShell({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [captureOpen, setCaptureOpen] = useState(false);

  return (
    <div className="flex min-h-dvh flex-1 bg-[#f0f1ed] text-[#171916] antialiased">
      {/* Barra de Navegação Lateral (Desktop) */}
      <div
        data-testid="nav-rail"
        className="sticky top-0 hidden h-dvh shrink-0 sm:block"
      >
        <Suspense fallback={<div className="h-full w-[88px] bg-[#f0f1ed]" />}>
          <NavigationRail items={APP_NAV_ITEMS} className="h-full" />
        </Suspense>
      </div>

      {/* Conteúdo Principal com Cabeçalho Integrado */}
      <div className="flex min-w-0 flex-1 flex-col px-4 sm:px-8 py-4 sm:py-6 max-w-[1680px] w-full mx-auto">
        <Suspense fallback={<div className="h-14 mb-6" />}>
          <AppHeader />
        </Suspense>
        <main className="flex min-w-0 flex-1 flex-col pb-32 sm:pb-12">
          {children}
        </main>
      </div>

      {/* Barra de Navegação no Celular */}
      <div
        data-testid="nav-bar"
        className="fixed inset-x-0 bottom-0 z-10 sm:hidden border-t border-black/10 bg-white"
      >
        <Suspense fallback={<div className="h-20 bg-white" />}>
          <NavigationBar items={APP_NAV_ITEMS} />
        </Suspense>
      </div>

      {/* FAB rápido apenas no celular */}
      <Fab
        icon="add"
        label="Capturar"
        onClick={() => setCaptureOpen(true)}
        className="fixed right-4 bottom-24 z-20 sm:hidden"
      />

      <CaptureDialog
        open={captureOpen}
        onOpenChange={setCaptureOpen}
        onSaved={() => {
          setCaptureOpen(false);
          toast("Ideia salva na caixa de entrada");
          void queryClient.invalidateQueries({ queryKey: queryKeys.inbox.all });
        }}
      />
    </div>
  );
}
