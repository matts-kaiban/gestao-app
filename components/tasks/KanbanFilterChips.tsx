"use client";

import { Chip } from "@/components/m3/chip";

type KanbanFilterChipsProps = {
  /** Nome acessível do grupo, p. ex. "Filtrar por etapa". */
  label: string;
  /** Texto do chip que limpa o filtro, p. ex. "Todas as etapas". */
  allLabel: string;
  options: { id: string; name: string }[];
  /** `undefined` = sem filtro. */
  value: string | undefined;
  onChange: (id: string | undefined) => void;
};

/** Filtro do kanban em chips: um por opção, mais o que mostra tudo. */
export function KanbanFilterChips({
  label,
  allLabel,
  options,
  value,
  onChange,
}: KanbanFilterChipsProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-2"
    >
      <Chip
        variant="filter"
        selected={value === undefined}
        onClick={() => onChange(undefined)}
      >
        {allLabel}
      </Chip>
      {options.map((option) => (
        <Chip
          key={option.id}
          variant="filter"
          selected={value === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </Chip>
      ))}
    </div>
  );
}
