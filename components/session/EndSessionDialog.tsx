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
import { aiErrorMessage } from "@/lib/ai/client";
import {
  useEndSession,
  useProjectBundle,
  useResumeNoteSuggestion,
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
  const [note, setNoteState] = useState("");
  // Sugestão que chegou com o campo já preenchido: vira prévia, nunca sobrescreve.
  const [preview, setPreview] = useState<string | null>(null);
  const noteRef = useRef("");
  const { data: bundle } = useProjectBundle(projectId);
  const end = useEndSession();
  const applied = useRef(false);

  const setNote = (value: string) => {
    noteRef.current = value;
    setNoteState(value);
  };
  // Campo vazio: preenche. Com texto: mostra a prévia ("Usar sugestão" / "Descartar").
  const offer = (text: string) => {
    if (noteRef.current.trim()) setPreview(text);
    else setNote(text);
  };
  // Erro da sugestão automática é só uma dica; o do botão é um alerta.
  const [explicit, setExplicit] = useState(false);

  // Projeto marcado "Não enviar para a IA": sem botão e sem chamada (TRD 5.4).
  const aiAllowed = bundle ? !bundle.project.ai_disabled : null;
  // Em cache por projeto + última nota: reabrir não chama a IA de novo.
  const suggest = useResumeNoteSuggestion(
    projectId,
    bundle?.latestNote?.id ?? null,
    aiAllowed === true,
  );

  // A sugestão chega ao abrir; só preenche se a pessoa ainda não digitou nada.
  const suggestedText = suggest.data?.text;
  useEffect(() => {
    if (!suggestedText || applied.current) return;
    applied.current = true;
    offer(suggestedText);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestedText]);

  // "Sugerir com IA": pede outra de propósito.
  const requestAnother = () => {
    setExplicit(true);
    void suggest.refetch().then((result) => {
      if (result.data) offer(result.data.text);
    });
  };

  const text = note.trim();
  const busy = end.isPending;

  // mutateAsync: o diálogo pode desmontar antes de a promessa terminar (a
  // sessão encerrada some da tela), e callbacks do `mutate` não rodariam.
  const finish = (withNote: boolean) =>
    end.mutateAsync({ sessionId, note: withNote ? text : undefined }).then(
      () => {
        if (withNote) toast("Nota salva");
        onDone();
      },
      () => toast.error("Não foi possível salvar. Tente de novo."),
    );

  const suggestError = suggest.isError ? aiErrorMessage(suggest.error) : null;
  const generating = suggest.isFetching;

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
        {preview !== null && (
          <div
            role="group"
            aria-label="Sugestão da IA"
            className="flex flex-col gap-2 rounded-m3-md bg-surface-container-highest p-3"
          >
            <p className="text-label-m text-on-surface-variant">
              Sugestão da IA
            </p>
            <p className="text-body-m break-words text-on-surface">{preview}</p>
            <div className="flex gap-2 self-end">
              <Button variant="text" onClick={() => setPreview(null)}>
                Descartar
              </Button>
              <Button
                variant="tonal"
                onClick={() => {
                  setNote(preview);
                  setPreview(null);
                }}
              >
                Usar sugestão
              </Button>
            </div>
          </div>
        )}
        {generating && (
          <p role="status" className="text-body-s text-on-surface-variant">
            Gerando sugestão…
          </p>
        )}
        {!generating &&
          suggestError &&
          (explicit ? (
            <p role="alert" className="text-body-s text-error">
              {suggestError}
            </p>
          ) : (
            <p data-testid="suggest-hint" className="text-body-s text-on-surface-variant">
              {suggestError}
            </p>
          ))}
        {aiAllowed && (
          <Button
            variant="tonal"
            className="self-start"
            disabled={generating || busy}
            onClick={requestAnother}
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
