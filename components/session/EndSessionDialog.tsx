"use client";

import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/textarea";
import { AiRequestError, aiErrorMessage } from "@/lib/ai/client";
import {
  useEndSession,
  useProjectBundle,
  useSuggestResumeNote,
} from "@/lib/data/hooks";

export type EndSessionDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  /** Projeto da sessão (pode não ser o da tela: ao trocar de projeto é o anterior). */
  projectId: string;
  /** A sessão já foi encerrada (troca de projeto, expiração): só falta a nota. */
  alreadyEnded?: boolean;
  title?: string;
};

const LIMIT_MESSAGE =
  "A IA gratuita atingiu o limite agora. Você pode escrever a nota.";

/**
 * Pede a nota de retomada ao encerrar uma sessão (P6): campo livre, "Sugerir
 * com IA" (só preenche; nada é gravado sem o "Salvar"), "Salvar" e "Pular".
 */
export function EndSessionDialog({
  open,
  onOpenChange,
  title = "Encerrar sessão",
  ...form
}: EndSessionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <EndSessionForm
          title={title}
          onDone={() => onOpenChange(false)}
          {...form}
        />
      </DialogContent>
    </Dialog>
  );
}

function EndSessionForm({
  title,
  sessionId,
  projectId,
  alreadyEnded = false,
  onDone,
}: Omit<EndSessionDialogProps, "open" | "onOpenChange"> & {
  title: string;
  onDone: () => void;
}) {
  const fieldId = useId();
  const [note, setNote] = useState("");
  const { data: bundle } = useProjectBundle(projectId);
  const suggest = useSuggestResumeNote();
  const end = useEndSession();
  const requested = useRef(false);

  // Projeto marcado "Não enviar para a IA": sem botão e sem chamada (TRD 5.4).
  const aiAllowed = bundle ? !bundle.project.ai_disabled : null;

  const requestSuggestion = () =>
    suggest.mutate(projectId, {
      // Só preenche se a pessoa ainda não digitou nada.
      onSuccess: ({ text }) => setNote((current) => (current.trim() ? current : text)),
    });

  // A sugestão vem já ao abrir; "Sugerir com IA" pede outra.
  useEffect(() => {
    if (aiAllowed !== true || requested.current) return;
    requested.current = true;
    requestSuggestion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiAllowed]);

  const text = note.trim();
  const busy = end.isPending;

  const finish = (withNote: boolean) =>
    end.mutate(
      { sessionId, note: withNote ? text : undefined },
      {
        onSuccess: () => {
          if (withNote) toast("Nota salva");
          onDone();
        },
        onError: () => toast.error("Não foi possível salvar. Tente de novo."),
      },
    );

  const suggestError = suggest.isError
    ? suggest.error instanceof AiRequestError && suggest.error.status === 503
      ? LIMIT_MESSAGE
      : aiErrorMessage(suggest.error)
    : null;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          Projeto {bundle ? `“${bundle.project.name}”` : "…"}. Uma nota curta
          ajuda a retomar de onde você parou.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-2">
        <label htmlFor={fieldId} className="text-label-l text-on-surface">
          Nota de retomada
        </label>
        <Textarea
          id={fieldId}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Deixe uma nota rápida…"
          maxLength={2000}
          autoFocus
        />
        {suggest.isPending && (
          <p role="status" className="text-body-s text-on-surface-variant">
            Gerando sugestão…
          </p>
        )}
        {suggestError && (
          <p role="alert" className="text-body-s text-error">
            {suggestError}
          </p>
        )}
        {aiAllowed && (
          <Button
            variant="tonal"
            className="self-start"
            disabled={suggest.isPending || busy}
            onClick={requestSuggestion}
          >
            <Icon name="auto_awesome" size={20} />
            Sugerir com IA
          </Button>
        )}
      </div>

      <DialogFooter>
        <Button
          variant="text"
          disabled={busy}
          onClick={() => (alreadyEnded ? onDone() : finish(false))}
        >
          Pular
        </Button>
        <Button disabled={!text || busy} onClick={() => finish(true)}>
          Salvar
        </Button>
      </DialogFooter>
    </>
  );
}
