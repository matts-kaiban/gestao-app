import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { Providers } from "@/components/providers";
import { SessionWatcher } from "@/components/session/SessionWatcher";

// Shell autenticado (o proxy já manda para /login quem não tem sessão).
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Providers>
      <SessionWatcher />
      <AppShell>{children}</AppShell>
    </Providers>
  );
}
