"use client";

import { useState } from "react";
import { EndSessionDialog } from "@/components/session/EndSessionDialog";
import { Icon } from "@/components/ui/icon";
import { useSessionWithoutNote } from "@/lib/data/hooks";

/**
 * Aviso da central quando a última sessão do projeto terminou sem nota
 * (expirou ou foi pulada). "Escrever nota" abre o mesmo diálogo, já com a
 * sugestão da IA para aceitar ou editar.
 */
export function MissingNoteBanner({ projectId }: { projectId: string }) {
  const { data: session } = useSessionWithoutNote(projectId);
  const [open, setOpen] = useState(false);

  if (!session) return null;

  return (
    <>
      <div
        role="status"
        className="flex flex-wrap items-center gap-3 rounded-[20px] bg-[#fff1bf] px-4 py-3 text-[#171916]"
      >
        <Icon name="edit_note" size={20} className="text-[#7a5c00]" />
        <p className="min-w-0 flex-1 text-sm">
          Você não deixou uma nota da última vez
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-9 cursor-pointer rounded-full bg-[#171916] px-4 text-sm font-medium text-white hover:bg-black"
        >
          Escrever nota
        </button>
      </div>
      <EndSessionDialog
        open={open}
        onOpenChange={setOpen}
        sessionId={session.id}
        projectId={projectId}
        alreadyEnded
        title="Escrever nota"
      />
    </>
  );
}
