"use client";

import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { TAG_COLORS, TagSwatch, tagSwatch } from "@/components/tasks/TagLabel";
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
import { Input } from "@/components/ui/input";
import { useCategories, useCategoryMutation } from "@/lib/data/hooks";
import type { CategoryRow } from "@/lib/data/mappers";
import { cn } from "@/lib/utils";

const DEFAULT_COLOR = "primary";

/** Escolha da cor entre as do tema (a mesma paleta das etiquetas). */
function ColorPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (color: string) => void;
}) {
  const group = useId();
  return (
    <div
      role="radiogroup"
      aria-label="Cor"
      className="flex flex-wrap items-center gap-3"
    >
      {TAG_COLORS.map((color) => {
        const swatch = tagSwatch(color.value);
        return (
          <label
            key={color.value}
            className="relative inline-flex size-8 cursor-pointer items-center justify-center"
          >
            <input
              type="radio"
              name={group}
              aria-label={color.label}
              checked={value === color.value}
              onChange={() => onChange(color.value)}
              className="peer absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <span
              aria-hidden="true"
              className={cn(
                "size-6 rounded-m3-full outline-offset-2 outline-primary peer-checked:outline-2 peer-focus-visible:outline-2",
                swatch.className,
              )}
            />
          </label>
        );
      })}
    </div>
  );
}

function CategoryDot({ color }: { color: string | null }) {
  return tagSwatch(color).className ? (
    <TagSwatch color={color} className="size-4" />
  ) : (
    <span
      aria-hidden="true"
      className="size-4 shrink-0 rounded-m3-full bg-outline-variant"
    />
  );
}

function EditDialog({
  category,
  onClose,
}: {
  category: CategoryRow | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={category !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {category && <EditForm key={category.id} category={category} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({
  category,
  onClose,
}: {
  category: CategoryRow;
  onClose: () => void;
}) {
  const mutation = useCategoryMutation();
  const nameId = useId();
  const [name, setName] = useState(category.name);
  const [color, setColor] = useState<string | null>(category.color);
  const empty = name.trim() === "";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (empty) return;
    mutation.mutate(
      { type: "update", id: category.id, patch: { name, color } },
      {
        onSuccess: onClose,
        onError: () => toast.error("Não foi possível salvar a categoria."),
      },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Editar categoria</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        <label htmlFor={nameId} className="text-label-l text-on-surface-variant">
          Nome
        </label>
        <Input
          id={nameId}
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={empty}
        />
      </div>
      <ColorPicker value={color} onChange={setColor} />
      <DialogFooter>
        <Button type="button" variant="text" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={empty || mutation.isPending}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

function DeleteDialog({
  category,
  onClose,
}: {
  category: CategoryRow | null;
  onClose: () => void;
}) {
  const mutation = useCategoryMutation();
  return (
    <Dialog open={category !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir categoria?</DialogTitle>
          <DialogDescription>
            A categoria “{category?.name}” será excluída. Os projetos e modelos
            dela continuam existindo, sem categoria.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="text" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={mutation.isPending}
            onClick={() =>
              category &&
              mutation.mutate(
                { type: "delete", id: category.id },
                {
                  onSuccess: onClose,
                  onError: () =>
                    toast.error("Não foi possível excluir a categoria."),
                },
              )
            }
          >
            Excluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Categorias dos projetos: criar, renomear, recolorir (paleta do tema) e excluir. */
export function Categories() {
  const { data: categories, isPending, isError, refetch } = useCategories();
  const mutation = useCategoryMutation();
  const nameId = useId();
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<string | null>(DEFAULT_COLOR);
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [deleting, setDeleting] = useState<CategoryRow | null>(null);

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (newName.trim() === "") return;
    mutation.mutate(
      { type: "create", input: { name: newName, color: newColor } },
      {
        onSuccess: () => setNewName(""),
        onError: () => toast.error("Não foi possível criar a categoria."),
      },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={add} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={nameId} className="sr-only">
            Nome da nova categoria
          </label>
          <Input
            id={nameId}
            value={newName}
            maxLength={60}
            placeholder="Nome da nova categoria"
            onChange={(event) => setNewName(event.target.value)}
            className="min-w-48 flex-1"
          />
          <Button
            type="submit"
            variant="tonal"
            aria-label="Adicionar categoria"
            disabled={newName.trim() === "" || mutation.isPending}
          >
            <Icon name="add" size={20} />
            Adicionar
          </Button>
        </div>
        <ColorPicker value={newColor} onChange={setNewColor} />
      </form>

      {isPending ? (
        <p role="status" className="text-body-m text-on-surface-variant">
          Carregando categorias…
        </p>
      ) : isError ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-body-m text-error">
            Não foi possível carregar as categorias.
          </p>
          <Button variant="tonal" onClick={() => void refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : categories.length === 0 ? (
        <p className="text-body-m text-on-surface-variant">
          Nenhuma categoria ainda.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-outline-variant">
          {categories.map((category) => (
            <li
              key={category.id}
              className="flex items-center gap-3 py-2"
            >
              <CategoryDot color={category.color} />
              <span className="min-w-0 flex-1 truncate text-body-l">
                {category.name}
              </span>
              <Button
                variant="text"
                size="icon"
                aria-label={`Editar categoria ${category.name}`}
                onClick={() => setEditing(category)}
              >
                <Icon name="edit" />
              </Button>
              <Button
                variant="text"
                size="icon"
                aria-label={`Excluir categoria ${category.name}`}
                onClick={() => setDeleting(category)}
              >
                <Icon name="delete" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <EditDialog category={editing} onClose={() => setEditing(null)} />
      <DeleteDialog category={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
