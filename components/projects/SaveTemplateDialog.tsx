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
import { Input } from "@/components/ui/input";
import { useSaveTemplate } from "@/lib/data/hooks";
import type { ProjectRow } from "@/lib/data/mappers";

type SaveTemplateDialogProps = {
  project: ProjectRow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * "Salvar como modelo" (IA8): copia etapas e tarefas (só título e peso) para
 * um modelo reutilizável em "Novo projeto → Usar modelo".
 */
export function SaveTemplateDialog({
  project,
  open,
  onOpenChange,
}: SaveTemplateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open && (
          <SaveTemplateForm
            project={project}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SaveTemplateForm({
  project,
  onDone,
}: {
  project: ProjectRow;
  onDone: () => void;
}) {
  const save = useSaveTemplate();
  const nameId = useId();
  const [name, setName] = useState(project.name);
  const [invalid, setInvalid] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setInvalid(true);
      return;
    }
    save.mutate(
      { projectId: project.id, name: trimmed },
      {
        onSuccess: () => {
          toast("Modelo salvo. Use em Novo projeto.");
          onDone();
        },
        onError: () => toast.error("Não foi possível salvar o modelo."),
      },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Salvar como modelo</DialogTitle>
        <DialogDescription>
          As etapas e tarefas deste projeto viram um modelo, sem datas nem
          status. Tarefas que se repetem ficam de fora.
          {project.ai_disabled &&
            " Como este projeto não vai para a IA, o modelo também não vai."}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-1">
        <label htmlFor={nameId} className="text-label-l">
          Nome do modelo
        </label>
        <Input
          id={nameId}
          autoFocus
          value={name}
          maxLength={200}
          aria-invalid={invalid || undefined}
          onChange={(e) => {
            setName(e.target.value);
            setInvalid(false);
          }}
        />
        {invalid && <p className="text-body-s text-error">Digite um nome.</p>}
      </div>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="text" />}>
          Cancelar
        </DialogClose>
        <Button type="submit" disabled={save.isPending}>
          Salvar modelo
        </Button>
      </DialogFooter>
    </form>
  );
}
