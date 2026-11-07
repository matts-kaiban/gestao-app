"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Suspense, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { CaptureDialog } from "@/components/inbox/CaptureDialog";
import { Fab } from "@/components/m3/fab";
import { NavigationBar } from "@/components/m3/navigation-bar";
import type { NavItem } from "@/components/m3/navigation-items";
import { NavigationRail } from "@/components/m3/navigation-rail";
import { SearchCommand } from "@/components/search/SearchCommand";
import { queryKeys } from "@/lib/data/query-keys";

export const APP_NAV_ITEMS: NavItem[] = [
  { href: "/hoje", icon: "today", label: "Hoje" },
  { href: "/caixa", icon: "inbox", label: "Caixa" },
  { href: "/projetos", icon: "folder", label: "Projetos" },
  { href: "/kanban", icon: "view_kanban", label: "Kanban" },
  { href: "/todas", icon: "checklist", label: "Todas" },
  { href: "/configuracoes", icon: "settings", label: "Configurações" },
];

// Shell do app autenticado: navigation rail a partir da largura média (sm),
// navigation bar no celular e o FAB "Capturar" sempre visível.
export function AppShell({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [captureOpen, setCaptureOpen] = useState(false);

  return (
    <div className="flex min-h-dvh flex-1 bg-surface text-on-surface">
      <div
        data-testid="nav-rail"
        className="sticky top-0 hidden h-dvh shrink-0 sm:block"
      >
        {/* Rotas com parâmetro dinâmico (/projetos/[id]) só conhecem o
            pathname na requisição: com cacheComponents, a navegação precisa
            de um Suspense próprio para o resto do shell ser pré-renderizado. */}
        <Suspense fallback={<div className="h-full w-20 bg-surface" />}>
          <NavigationRail items={APP_NAV_ITEMS} className="h-full" />
        </Suspense>
      </div>

      <main className="flex min-w-0 flex-1 flex-col pb-40 sm:pb-24">
        {children}
      </main>

      <div
        data-testid="nav-bar"
        className="fixed inset-x-0 bottom-0 z-10 sm:hidden"
      >
        <Suspense fallback={<div className="h-20 bg-surface-container" />}>
          <NavigationBar items={APP_NAV_ITEMS} />
        </Suspense>
      </div>

      <SearchCommand className="fixed top-4 right-4 z-20 shadow-elevation-1" />
      <Fab
        icon="add"
        label="Capturar"
        onClick={() => setCaptureOpen(true)}
        className="fixed right-4 bottom-24 z-20 sm:right-6 sm:bottom-6"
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
