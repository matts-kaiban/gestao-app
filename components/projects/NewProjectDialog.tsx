"use client";

import { useRouter } from "next/navigation";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { useCategories, useCreateProject } from "@/lib/data/hooks";

const NO_CATEGORY = "";

/** Botão "Novo projeto" + diálogo de criação manual (nome, categoria e prazo). */
export function NewProjectDialog() {
  const router = useRouter();
  const create = useCreateProject();
  const { data: categories = [] } = useCategories();
  const nameId = useId();
  const deadlineId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(NO_CATEGORY);
  const [deadline, setDeadline] = useState("");
  const [invalid, setInvalid] = useState(false);

  const reset = () => {
    setName("");
    setCategoryId(NO_CATEGORY);
    setDeadline("");
    setInvalid(false);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setInvalid(true);
      return;
    }
    create.mutate(
      {
        name: trimmed,
        categoryId: categoryId || null,
        deadline: deadline || null,
      },
      {
        onSuccess: (id) => {
          setOpen(false);
          reset();
          router.push(`/projetos/${id}`);
        },
        onError: () => toast.error("Não foi possível criar o projeto."),
      },
    );
  };

  const categoryName =
    categories.find((c) => c.id === categoryId)?.name ?? "Sem categoria";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button variant="tonal" />}>
        <Icon name="add" size={20} />
        Novo projeto
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Novo projeto</DialogTitle>
            <DialogDescription>
              Dê um nome agora. Etapas, tarefas e links você adiciona na central
              do projeto.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1">
            <label htmlFor={nameId} className="text-label-l">
              Nome do projeto
            </label>
            <Input
              id={nameId}
              autoFocus
              value={name}
              aria-invalid={invalid || undefined}
              onChange={(e) => {
                setName(e.target.value);
                setInvalid(false);
              }}
            />
            {invalid && (
              <p className="text-body-s text-error">Digite um nome.</p>
            )}
          </div>

          {categories.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-label-l">Categoria</span>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button variant="outlined" className="self-start" />}
                  aria-label={`Categoria: ${categoryName}`}
                >
                  <Icon name="label" size={20} />
                  {categoryName}
                  <Icon name="expand_more" size={20} />
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuRadioGroup
                    value={categoryId}
                    onValueChange={(value) => setCategoryId(String(value))}
                  >
                    <DropdownMenuRadioItem value={NO_CATEGORY} closeOnClick>
                      Sem categoria
                    </DropdownMenuRadioItem>
                    {categories.map((c) => (
                      <DropdownMenuRadioItem
                        key={c.id}
                        value={c.id}
                        closeOnClick
                      >
                        {c.name}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label htmlFor={deadlineId} className="text-label-l">
              Prazo (opcional)
            </label>
            <Input
              id={deadlineId}
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </div>

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="text" />}>
              Cancelar
            </DialogClose>
            <Button type="submit" disabled={create.isPending}>
              Criar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
