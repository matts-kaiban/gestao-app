"use client";

import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { useProjectLinkMutation } from "@/lib/data/hooks";
import type { ProjectLinkRow } from "@/lib/data/mappers";
import { linkLabel, normalizeLinkUrl, safeLinkHref } from "@/lib/domain/links";

type ProjectLinksProps = { projectId: string; links: ProjectLinkRow[] };

/** Links de apoio do projeto (P1): Figma, Drive, repositório etc. */
export function ProjectLinks({ projectId, links }: ProjectLinksProps) {
  const mutation = useProjectLinkMutation();
  const [adding, setAdding] = useState(false);

  return (
    <section
      aria-labelledby="links-title"
      className="flex flex-col gap-3 rounded-[24px] border border-black/5 bg-[#fafbf8] p-5 shadow-2xs"
    >
      <h2 id="links-title" className="text-base font-semibold text-[#191c18]">
        Links de apoio
      </h2>
      {links.length === 0 && !adding && (
        <p className="text-xs text-[#777b74]">
          Nenhum link ainda. Guarde aqui o Figma, o Drive, o repositório…
        </p>
      )}
      {links.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {links.map((link) => {
            const label = linkLabel(link);
            // Só http(s) vira âncora; o resto aparece como texto, sem clique.
            const href = safeLinkHref(link.url);
            return (
              <li
                key={link.id}
                className="inline-flex h-8 max-w-full items-center rounded-full border border-black/10 bg-white text-xs font-medium text-[#191c18] shadow-2xs"
              >
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="state-layer inline-flex h-full min-w-0 items-center gap-2 rounded-l-m3-sm pr-2 pl-2"
                  >
                    <Icon name="link" size={20} className="text-primary" />
                    <span className="truncate">{label}</span>
                  </a>
                ) : (
                  <span
                    title="Endereço inválido: só links http(s) abrem"
                    className="inline-flex h-full min-w-0 items-center gap-2 pr-2 pl-2 text-on-surface-variant"
                  >
                    <Icon name="warning" size={20} />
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
                  className="state-layer mr-1 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-m3-full text-on-surface-variant"
                >
                  <Icon name="close" size={20} />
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
        <Button
          variant="text"
          className="self-start"
          onClick={() => setAdding(true)}
        >
          <Icon name="add" size={20} />
          Adicionar link
        </Button>
      )}
    </section>
  );
}

type AddLinkFormProps = {
  onSave: (url: string, label: string | null) => void;
  onCancel: () => void;
  saving: boolean;
};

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
    <form
      onSubmit={submit}
      className="flex flex-col gap-3 rounded-m3-md border border-outline-variant p-3"
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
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
        />
        <Input
          aria-label="Nome do link (opcional)"
          placeholder="Nome (opcional)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onCancel()}
          className="sm:max-w-60"
        />
      </div>
      {invalid && (
        <p id={errorId} className="text-body-s text-error">
          Digite um endereço válido, como figma.com/arquivo.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="text" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          Salvar
        </Button>
      </div>
    </form>
  );
}
