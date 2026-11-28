"use client";

import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { useResumeNoteMutation, useResumeNotes } from "@/lib/data/hooks";
import type { ResumeNoteRow } from "@/lib/data/mappers";
import { PillButton, SummaryCard } from "./ProjectSummary";
import { noteDate } from "./ResumeCard";

/** Notas mostradas de início; "Ver mais" traz mais uma página. */
const FIRST_PAGE = 3;
const PAGE_SIZE = 20;

/**
 * Diário do projeto (P7): notas de retomada, da mais nova para a mais antiga.
 * Dá para escrever uma nota avulsa ("Nova nota"), editar e apagar.
 */
export function NotesDiary({ projectId }: { projectId: string }) {
  const [limit, setLimit] = useState(FIRST_PAGE);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<ResumeNoteRow | null>(null);
  const { data, isPending, isError } = useResumeNotes(projectId, limit);
  const mutation = useResumeNoteMutation();
  const notes = data?.notes ?? [];
  const count = data
    ? `${notes.length}${data.hasMore ? "+" : ""} ${notes.length === 1 && !data.hasMore ? "nota" : "notas"}`
    : undefined;

  return (
    <SummaryCard title="Diário de notas" meta={count}>
      {isPending && (
        <p role="status" className="text-sm text-[#777b74]">
          Carregando notas…
        </p>
      )}
      {isError && (
        <p role="alert" className="text-sm text-[#b42318]">
          Não foi possível carregar o diário.
        </p>
      )}
      {data && notes.length === 0 && !adding && (
        <p className="text-sm leading-[1.5] text-[#777b74]">
          Nenhuma nota ainda. Anote onde parou ao final de cada sessão para
          retomar mais rápido.
        </p>
      )}
      {notes.length > 0 && (
        <ul aria-label="Notas do diário" className="flex flex-col gap-3">
          {notes.map((note) => (
            <NoteItem
              key={note.id}
              note={note}
              onDelete={() => setDeleting(note)}
            />
          ))}
        </ul>
      )}
      {data?.hasMore && (
        <button
          type="button"
          onClick={() =>
            setLimit((value) => (value === FIRST_PAGE ? PAGE_SIZE : value + PAGE_SIZE))
          }
          className="cursor-pointer self-start text-sm font-medium text-[#777b74] hover:text-[#171916]"
        >
          Ver mais
        </button>
      )}

      {adding ? (
        <NoteForm
          label="Nova nota"
          saving={mutation.isPending}
          onCancel={() => setAdding(false)}
          onSave={(text) =>
            mutation.mutate(
              { type: "create", projectId, text },
              {
                onSuccess: () => {
                  setAdding(false);
                  toast("Nota salva no diário.");
                },
                onError: () => toast.error("Não foi possível salvar a nota."),
              },
            )
          }
        />
      ) : (
        <PillButton onClick={() => setAdding(true)}>Nova nota</PillButton>
      )}

      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apagar esta nota?</DialogTitle>
            <DialogDescription>
              A nota sai do diário do projeto. Isso não pode ser desfeito.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="text" />}>
              Cancelar
            </DialogClose>
            <Button
              type="button"
              variant="text"
              className="text-error"
              disabled={mutation.isPending}
              onClick={() =>
                deleting &&
                mutation.mutate(
                  { type: "delete", id: deleting.id },
                  {
                    onSuccess: () => {
                      setDeleting(null);
                      toast("Nota apagada.");
                    },
                    onError: () =>
                      toast.error("Não foi possível apagar a nota."),
                  },
                )
              }
            >
              Apagar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SummaryCard>
  );
}

function NoteItem({
  note,
  onDelete,
}: {
  note: ResumeNoteRow;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const mutation = useResumeNoteMutation();
  const when = noteDate.format(new Date(note.created_at));

  if (editing) {
    return (
      <li>
        <NoteForm
          label="Editar nota"
          initialValue={note.text}
          saving={mutation.isPending}
          onCancel={() => setEditing(false)}
          onSave={(text) =>
            mutation.mutate(
              { type: "update", id: note.id, text },
              {
                onSuccess: () => setEditing(false),
                onError: () => toast.error("Não foi possível editar a nota."),
              },
            )
          }
        />
      </li>
    );
  }

  return (
    <li className="flex items-start gap-2 rounded-[18px] bg-white px-3.5 py-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <time dateTime={note.created_at} className="text-xs text-[#777b74]">
          {when}
        </time>
        <p className="text-sm leading-[1.5] break-words whitespace-pre-line text-[#171916]">
          {note.text}
        </p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger className="-mr-1.5 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] hover:text-[#171916]">
          <Icon name="more_vert" size={20} label={`Ações da nota de ${when}`} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setEditing(true)}>
            <Icon name="edit" />
            Editar nota
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Icon name="delete" />
            Apagar nota
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

type NoteFormProps = {
  label: string;
  initialValue?: string;
  saving: boolean;
  onSave: (text: string) => void;
  onCancel: () => void;
};

function NoteForm({
  label,
  initialValue = "",
  saving,
  onSave,
  onCancel,
}: NoteFormProps) {
  const fieldId = useId();
  const [text, setText] = useState(initialValue);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    if (trimmed === initialValue.trim()) return onCancel();
    onSave(trimmed);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="sr-only">
        {label}
      </label>
      <textarea
        id={fieldId}
        autoFocus
        value={text}
        placeholder="Onde você parou? O que falta fazer?"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          }
        }}
        className="field-sizing-content max-h-48 min-h-20 w-full resize-none rounded-[18px] border border-[#e2e5de] bg-white px-3.5 py-2.5 text-sm leading-[1.5] text-[#171916] outline-none placeholder:text-[#777b74] focus-visible:border-[#171916]"
      />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-9 cursor-pointer rounded-full px-4 text-sm font-medium text-[#171916] hover:bg-[#f0f1ed]"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving || !text.trim()}
          className="h-9 cursor-pointer rounded-full bg-[#171916] px-4 text-sm font-medium text-white hover:bg-black disabled:cursor-default disabled:opacity-50"
        >
          Salvar
        </button>
      </div>
    </form>
  );
}
