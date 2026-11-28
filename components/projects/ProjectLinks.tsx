"use client";

import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/ui/icon";
import { useProjectLinkMutation } from "@/lib/data/hooks";
import type { ProjectLinkRow } from "@/lib/data/mappers";
import { linkLabel, normalizeLinkUrl, safeLinkHref } from "@/lib/domain/links";
import { PillButton, SummaryCard } from "./ProjectSummary";

type ProjectLinksProps = { projectId: string; links: ProjectLinkRow[] };

/** Links de apoio do projeto (P1): Figma, Drive, repositório etc. */
export function ProjectLinks({ projectId, links }: ProjectLinksProps) {
  const mutation = useProjectLinkMutation();
  const [adding, setAdding] = useState(false);

  return (
    <SummaryCard
      title="Links de apoio"
      meta={`${links.length} ${links.length === 1 ? "link" : "links"}`}
    >
      {links.length === 0 && !adding && (
        <p className="text-sm leading-[1.5] text-[#777b74]">
          Nenhum link ainda. Guarde aqui o Figma, o Drive, o repositório…
        </p>
      )}
      {links.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {links.map((link) => {
            const label = linkLabel(link);
            // Só http(s) vira âncora; o resto aparece como texto, sem clique.
            const href = safeLinkHref(link.url);
            return (
              <li
                key={link.id}
                className="flex h-10 min-w-0 items-center rounded-full bg-white text-sm font-medium text-[#171916]"
              >
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-l-full pr-2 pl-3.5 hover:bg-[#f0f1ed]/60"
                  >
                    <Icon
                      name="link"
                      size={20}
                      className="text-[18px]! text-[#777b74]"
                    />
                    <span className="truncate">{label}</span>
                  </a>
                ) : (
                  <span
                    title="Endereço inválido: só links http(s) abrem"
                    className="flex h-full min-w-0 flex-1 items-center gap-2 pr-2 pl-3.5 text-[#777b74]"
                  >
                    <Icon name="warning" size={20} className="text-[18px]!" />
                    <span className="truncate">{label}</span>
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Remover link ${label}`}
                  disabled={mutation.isPending}
                  onClick={() =>
                    mutation.mutate(
                      { type: "delete", id: link.id },
                      {
                        onError: () =>
                          toast.error("Não foi possível remover o link."),
                      },
                    )
                  }
                  className="mr-1.5 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] hover:text-[#171916]"
                >
                  <Icon name="close" size={20} className="text-[16px]!" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {adding ? (
        <AddLinkForm
          onCancel={() => setAdding(false)}
          onSave={(url, label) =>
            mutation.mutate(
              { type: "create", input: { projectId, url, label } },
              {
                onSuccess: () => setAdding(false),
                onError: () => toast.error("Não foi possível salvar o link."),
              },
            )
          }
          saving={mutation.isPending}
        />
      ) : (
        <PillButton onClick={() => setAdding(true)}>Adicionar link</PillButton>
      )}
    </SummaryCard>
  );
}

type AddLinkFormProps = {
  onSave: (url: string, label: string | null) => void;
  onCancel: () => void;
  saving: boolean;
};

const FIELD =
  "h-10 w-full min-w-0 rounded-full border border-[#e2e5de] bg-white px-3.5 text-sm text-[#171916] outline-none placeholder:text-[#777b74] focus-visible:border-[#171916] aria-invalid:border-[#b42318]";

function AddLinkForm({ onSave, onCancel, saving }: AddLinkFormProps) {
  const errorId = useId();
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [invalid, setInvalid] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const normalized = normalizeLinkUrl(url);
    if (!normalized) {
      setInvalid(true);
      return;
    }
    onSave(normalized, label.trim() || null);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <input
        aria-label="Endereço do link"
        placeholder="https://…"
        autoFocus
        inputMode="url"
        value={url}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(e) => {
          setUrl(e.target.value);
          setInvalid(false);
        }}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        className={FIELD}
      />
      <input
        aria-label="Nome do link (opcional)"
        placeholder="Nome (opcional)"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        className={FIELD}
      />
      {invalid && (
        <p id={errorId} className="px-1 text-xs text-[#b42318]">
          Digite um endereço válido, como figma.com/arquivo.
        </p>
      )}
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
          disabled={saving}
          className="h-9 cursor-pointer rounded-full bg-[#171916] px-4 text-sm font-medium text-white hover:bg-black disabled:cursor-default disabled:opacity-50"
        >
          Salvar
        </button>
      </div>
    </form>
  );
}
