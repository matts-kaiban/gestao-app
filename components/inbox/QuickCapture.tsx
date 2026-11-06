"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createInboxItem, normalizeCapture, type InboxRow } from "@/lib/data/inbox";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { clearDraft, readDraft, writeDraft } from "./draft";

type QuickCaptureProps = {
  /** `window`: página de atalho; fecha a janela depois de salvar. */
  mode?: "inline" | "window";
  /** Chamado depois de salvar (o item gravado). */
  onSaved?: (item: InboxRow) => void;
  className?: string;
};

type Feedback = "saved" | "empty" | "error" | null;

/**
 * Campo de captura rápida: Enter salva, Shift+Enter quebra a linha e
 * Ctrl+Enter salva e abre a caixa para processar. Nunca perde o texto: ele
 * fica num rascunho local (`captura-rascunho`) até o salvamento dar certo.
 */
export function QuickCapture({
  mode = "inline",
  onSaved,
  className,
}: QuickCaptureProps) {
  const router = useRouter();
  const fieldId = useId();
  const messageId = useId();
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [saving, setSaving] = useState(false);
  // Evita salvar duas vezes (Enter repetido) antes de o estado atualizar.
  const inFlight = useRef(false);
  const touched = useRef(false);
  // Texto mais recente do campo: o salvamento é assíncrono e a pessoa pode
  // continuar digitando enquanto ele roda.
  const latest = useRef("");

  // Rascunho do último uso: restaurado só se a pessoa ainda não digitou.
  useEffect(() => {
    const draft = readDraft();
    if (draft && !touched.current) {
      latest.current = draft;
      setText(draft);
    }
  }, []);

  const change = (e: ChangeEvent<HTMLTextAreaElement>) => {
    touched.current = true;
    const next = e.target.value;
    latest.current = next;
    setText(next);
    setFeedback(null);
    // Guarda enquanto digita: se a aba fechar no meio, a ideia continua lá.
    if (next) writeDraft(next);
    else clearDraft();
  };

  const submit = async (openInbox: boolean) => {
    if (inFlight.current) return;
    const normalized = normalizeCapture(text);
    if (!normalized) {
      setFeedback("empty");
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setFeedback(null);
    // Rascunho antes da rede: se tudo falhar, o texto já está guardado.
    writeDraft(text);
    try {
      const item = await createInboxItem(createBrowserSupabase(), normalized);
      touched.current = true;
      // Só limpa se nada novo foi digitado durante o salvamento; senão o
      // texto novo (e o rascunho dele) fica.
      if (latest.current === text) {
        clearDraft();
        latest.current = "";
        setText("");
      }
      setFeedback("saved");
      onSaved?.(item);
      if (openInbox) {
        router.push(`/caixa?processar=${item.id}`);
      } else if (mode === "window" && latest.current === "") {
        // Só fecha janelas abertas como app; numa aba comum, nada acontece e
        // o "Salvo" com o campo limpo deixa digitar a próxima ideia.
        window.close();
      }
    } catch {
      writeDraft(latest.current);
      setFeedback("error");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void submit(e.ctrlKey || e.metaKey);
  };

  const message =
    feedback === "empty"
      ? "Digite algo antes de salvar."
      : feedback === "error"
        ? "Não consegui salvar, tente de novo"
        : feedback === "saved"
          ? "Salvo"
          : null;

  return (
    <div className={className}>
      <div className="flex flex-col gap-2">
        <Textarea
          id={fieldId}
          aria-label="Ideia"
          aria-invalid={feedback === "empty" || feedback === "error" || undefined}
          aria-describedby={messageId}
          // O campo é o único objetivo da tela: já abre pronto para digitar.
          autoFocus
          rows={mode === "window" ? 3 : 2}
          placeholder="O que veio à cabeça?"
          value={text}
          onChange={change}
          onKeyDown={keyDown}
        />
        <div
          id={messageId}
          role={feedback === "error" || feedback === "empty" ? "alert" : "status"}
          className={
            feedback === "error" || feedback === "empty"
              ? "min-h-5 text-body-s text-error"
              : "min-h-5 text-body-s text-on-surface-variant"
          }
        >
          {message}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="text-body-s text-on-surface-variant">
          Enter salva · Shift+Enter nova linha · Ctrl+Enter salva e processa
        </p>
        <Button type="button" disabled={saving} onClick={() => void submit(false)}>
          Salvar
        </Button>
      </div>
    </div>
  );
}
