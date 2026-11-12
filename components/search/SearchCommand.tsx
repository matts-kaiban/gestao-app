"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useOpenTaskDetail } from "@/components/tasks/TaskDetailProvider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useSearch } from "@/lib/data/hooks";
import {
  groupResults,
  MIN_SEARCH_LENGTH,
  type SearchKind,
  type SearchResult,
} from "@/lib/data/search";
import type { IconName } from "@/lib/design/icons";
import { cn } from "@/lib/utils";

const DEBOUNCE_MS = 250;

const GROUPS: Record<SearchKind, { label: string; icon: IconName }> = {
  project: { label: "Projetos", icon: "folder" },
  task: { label: "Tarefas", icon: "checklist" },
  inbox: { label: "Ideias na caixa", icon: "inbox" },
};

/** Texto digitado, atualizado só depois de `ms` sem digitar. */
function useDebounced(value: string, ms: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function SearchPanel({ onSelect }: { onSelect: (result: SearchResult) => void }) {
  const listId = useId();
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const query = text.trim();
  const debounced = useDebounced(query, DEBOUNCE_MS);
  const enabled = debounced.length >= MIN_SEARCH_LENGTH;
  const { data, isFetching, isError } = useSearch(debounced, enabled);
  const activeRef = useRef<HTMLLIElement>(null);

  // Só mostra o que responde ao texto atual (nada do texto anterior).
  const settled = enabled && debounced === query && !isFetching;
  const groups = useMemo(
    () => (settled && data ? groupResults(data) : []),
    [settled, data],
  );
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  // Posição de cada resultado na lista corrida (a navegação por setas anda nela).
  const indexed = useMemo(
    () =>
      groups.map((group, i) => ({
        ...group,
        start: groups
          .slice(0, i)
          .reduce((total, previous) => total + previous.items.length, 0),
      })),
    [groups],
  );
  const activeIndex = Math.min(active, Math.max(flat.length - 1, 0));
  const optionId = (index: number) => `${listId}-option-${index}`;

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, flat]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (flat.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((activeIndex + 1) % flat.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((activeIndex - 1 + flat.length) % flat.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      onSelect(flat[activeIndex]);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Icon
          name="search"
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-on-surface-variant"
        />
        <input
          autoFocus
          role="combobox"
          aria-label="Buscar"
          aria-expanded={flat.length > 0}
          aria-controls={listId}
          aria-activedescendant={flat.length > 0 ? optionId(activeIndex) : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder="Buscar projetos, tarefas e ideias"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="h-14 w-full rounded-m3-xs border border-outline bg-transparent pr-4 pl-14 text-body-l text-on-surface caret-primary outline-none placeholder:text-on-surface-variant hover:border-on-surface focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
        />
      </div>

      <div className="h-80 overflow-y-auto">
        {query.length >= MIN_SEARCH_LENGTH && !settled && !isError && (
          <p role="status" className="p-2 text-body-m text-on-surface-variant">
            Buscando…
          </p>
        )}
        {isError && enabled && (
          <p role="alert" className="p-2 text-body-m text-error">
            Não foi possível buscar agora.
          </p>
        )}
        {settled && flat.length === 0 && (
          <p role="status" className="p-2 text-body-m text-on-surface-variant">
            Nada encontrado
          </p>
        )}
        <ul
          id={listId}
          role="listbox"
          aria-label="Resultados da busca"
          className="flex flex-col gap-2"
        >
          {indexed.map((group) => {
            const headingId = `${listId}-${group.kind}`;
            return (
              <li key={group.kind} role="presentation">
                <div
                  id={headingId}
                  className="px-3 py-1 text-label-l text-on-surface-variant"
                >
                  {GROUPS[group.kind].label}
                </div>
                <ul role="group" aria-labelledby={headingId}>
                  {group.items.map((item, position) => {
                    const index = group.start + position;
                    const selected = index === activeIndex;
                    return (
                      <li
                        key={`${item.kind}-${item.id}`}
                        id={optionId(index)}
                        ref={selected ? activeRef : undefined}
                        role="option"
                        aria-selected={selected}
                        onMouseMove={() => setActive(index)}
                        onClick={() => onSelect(item)}
                        className={cn(
                          "flex min-h-12 cursor-pointer items-center gap-3 rounded-m3-md px-3 py-2 text-body-l",
                          selected
                            ? "bg-secondary-container text-on-secondary-container"
                            : "text-on-surface",
                        )}
                      >
                        <Icon name={GROUPS[item.kind].icon} size={20} />
                        <span className="min-w-0 flex-1 break-words">
                          {item.title}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/**
 * Busca global: botão de lupa (celular não tem teclado) e atalho Ctrl+K / Cmd+K
 * em qualquer tela. Projeto abre a central, tarefa abre o detalhe e ideia da
 * caixa abre o processamento.
 */
export function SearchCommand({
  className,
  trigger,
}: {
  className?: string;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const openTask = useOpenTaskDetail();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        // Só abre (Esc fecha): repetir o atalho nunca fecha por engano.
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const select = (result: SearchResult) => {
    setOpen(false);
    if (result.kind === "project") router.push(`/projetos/${result.id}`);
    else if (result.kind === "inbox")
      router.push(`/caixa?processar=${result.id}`);
    else openTask?.(result.id);
  };

  return (
    <>
      {trigger ? (
        <div
          role="button"
          tabIndex={0}
          aria-label="Buscar (Ctrl+K)"
          onClick={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpen(true);
            }
          }}
          className={className}
        >
          {trigger}
        </div>
      ) : (
        <Button
          variant="tonal"
          size="icon"
          aria-label="Buscar"
          title="Buscar (Ctrl+K)"
          aria-keyshortcuts="Control+K Meta+K"
          onClick={() => setOpen(true)}
          className={className}
        >
          <Icon name="search" />
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[20%] translate-y-0 gap-0 p-4 sm:p-6">
          <DialogTitle className="sr-only">Buscar</DialogTitle>
          <DialogDescription className="sr-only">
            Digite pelo menos 2 letras. Use as setas para escolher e Enter para
            abrir.
          </DialogDescription>
          <SearchPanel onSelect={select} />
        </DialogContent>
      </Dialog>
    </>
  );
}
