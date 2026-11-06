import type { Metadata } from "next";
import { QuickCapture } from "@/components/inbox/QuickCapture";

export const metadata: Metadata = { title: "Capturar · Gestão App" };

// Captura mínima, fora do shell (sem navegação): é a janela do atalho de teclado.
// O proxy já exige sessão; sem ela, vai para /login.
export default function CapturarPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 bg-surface px-4 py-6 text-on-surface">
      <h1 className="text-title-l">Capturar ideia</h1>
      <QuickCapture mode="window" />
    </main>
  );
}
