"use client";

import { useState } from "react";
import { EndSessionDialog } from "@/components/session/EndSessionDialog";
import { Button } from "@/components/ui/button";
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
        className="flex flex-wrap items-center gap-3 rounded-m3-md bg-tertiary-container px-4 py-3 text-on-tertiary-container"
      >
        <Icon name="edit_note" />
        <p className="text-body-l min-w-0 flex-1">
          Você não deixou uma nota da última vez
        </p>
        <Button variant="tonal" onClick={() => setOpen(true)}>
          Escrever nota
        </Button>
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
