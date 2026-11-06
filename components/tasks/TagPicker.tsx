"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Chip } from "@/components/m3/chip";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { useSetTaskTags, useTags, useUpsertTag } from "@/lib/data/hooks";
import type { Tag } from "@/lib/data/tags";
import { cn } from "@/lib/utils";
import { TAG_COLORS, TagLabel, TagSwatch } from "./TagLabel";

type TagPickerProps = {
  taskId: string;
  selectedIds: string[];
};

/**
 * Etiquetas da tarefa: mostra as aplicadas e, ao editar, todas as etiquetas
 * como chips de filtro (tocar aplica ou tira) e o formulário de etiqueta nova
 * (nome + cor da paleta do tema), que já entra aplicada.
 */
export function TagPicker({ taskId, selectedIds }: TagPickerProps) {
  const tags = useTags();
  const setTags = useSetTaskTags(taskId);
  const upsert = useUpsertTag();
  const [editing, setEditing] = useState(false);
  const all = tags.data ?? [];
  const selected = all.filter((t) => selectedIds.includes(t.id));

  const apply = (ids: string[]) =>
    setTags.mutate(ids, {
      onError: () => toast.error("Não foi possível salvar as etiquetas."),
    });
  const toggle = (id: string) =>
    apply(
      selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id],
    );

  const create = async (name: string, color: string) => {
    const existing = all.find(
      (t) => t.name.trim().toLowerCase() === name.trim().toLowerCase(),
    );
    if (existing) {
      if (!selectedIds.includes(existing.id))
        apply([...selectedIds, existing.id]);
      return true;
    }
    try {
      const tag = await upsert.mutateAsync({ name, color });
      apply([...selectedIds, tag.id]);
      return true;
    } catch {
      toast.error("Não foi possível criar a etiqueta.");
      return false;
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {selected.length === 0 && !editing && (
          <span className="text-body-m text-on-surface-variant">
            Nenhuma etiqueta.
          </span>
        )}
        {!editing &&
          selected.map((tag) => (
            <TagLabel key={tag.id} name={tag.name} color={tag.color} />
          ))}
        <Button
          variant="text"
          aria-expanded={editing}
          onClick={() => setEditing((v) => !v)}
        >
          <Icon name={editing ? "check" : "label"} size={20} />
          {editing ? "Concluir etiquetas" : "Editar etiquetas"}
        </Button>
      </div>

      {editing && (
        <div className="flex flex-col gap-4 rounded-m3-md border border-outline-variant p-3">
          {tags.isPending ? (
            <p role="status" className="text-body-m text-on-surface-variant">
              Carregando etiquetas…
            </p>
          ) : tags.isError ? (
            <p role="alert" className="text-body-m text-error">
              Não foi possível carregar as etiquetas.
            </p>
          ) : all.length ? (
            <div
              role="group"
              aria-label="Etiquetas disponíveis"
              className="flex flex-wrap gap-2"
            >
              {all.map((tag) => (
                <TagChip
                  key={tag.id}
                  tag={tag}
                  selected={selectedIds.includes(tag.id)}
                  onToggle={() => toggle(tag.id)}
                />
              ))}
            </div>
          ) : (
            <p className="text-body-m text-on-surface-variant">
              Nenhuma etiqueta criada ainda.
            </p>
          )}
          <NewTagForm onCreate={create} busy={upsert.isPending} />
        </div>
      )}
    </div>
  );
}

function TagChip({
  tag,
  selected,
  onToggle,
}: {
  tag: Tag;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <Chip
      variant="filter"
      selected={selected}
      onClick={onToggle}
      aria-label={tag.name}
      className="max-w-full"
    >
      {!selected && <TagSwatch color={tag.color} className="size-3" />}
      <span className="truncate">{tag.name}</span>
    </Chip>
  );
}

function NewTagForm({
  onCreate,
  busy,
}: {
  onCreate: (name: string, color: string) => Promise<boolean>;
  busy: boolean;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(TAG_COLORS[0].value);
  const [error, setError] = useState(false);

  const submit = async () => {
    const text = name.trim();
    if (!text) {
      setError(true);
      return;
    }
    if (await onCreate(text, color)) {
      setName("");
      setError(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      noValidate
    >
      <p className="text-title-s text-on-surface">Nova etiqueta</p>
      <Input
        aria-label="Nome da nova etiqueta"
        placeholder="Nome da etiqueta"
        value={name}
        maxLength={40}
        aria-invalid={error || undefined}
        onChange={(e) => {
          setName(e.target.value);
          setError(false);
        }}
      />
      {error && (
        <p role="alert" className="text-body-s text-error">
          Informe o nome da etiqueta.
        </p>
      )}
      <div
        role="radiogroup"
        aria-label="Cor da etiqueta"
        className="flex flex-wrap gap-1"
      >
        {TAG_COLORS.map((option) => {
          const checked = option.value === color;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={option.label}
              title={option.label}
              onClick={() => setColor(option.value)}
              className={cn(
                "state-layer flex size-10 cursor-pointer items-center justify-center rounded-m3-full",
                checked && "bg-secondary-container",
              )}
            >
              <TagSwatch
                color={option.value}
                className={cn(
                  "size-6",
                  checked && "ring-2 ring-on-secondary-container",
                )}
              />
            </button>
          );
        })}
      </div>
      <Button type="submit" variant="tonal" className="self-start" disabled={busy}>
        <Icon name="add" size={20} />
        Criar etiqueta
      </Button>
    </form>
  );
}
