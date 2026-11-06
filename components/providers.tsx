"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { TaskDetailProvider } from "@/components/tasks/TaskDetailProvider";
import { Toaster } from "@/components/ui/sonner";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Volta para a aba (ou para o app no celular) = dados frescos do outro dispositivo.
        refetchOnWindowFocus: true,
      },
    },
  });
}

/** Providers do app autenticado: TanStack Query, detalhe da tarefa e o snackbar (Sonner). */
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <TaskDetailProvider>{children}</TaskDetailProvider>
      <Toaster />
    </QueryClientProvider>
  );
}
