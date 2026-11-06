"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import type { AttachmentRow } from "@/lib/data/attachments";
import {
  attachmentUrl,
  useAttachmentMutation,
  useAttachments,
} from "@/lib/data/hooks";
import { safeLinkHref } from "@/lib/domain/links";

/** Erros da validação local (tamanho, link) já vêm em português para o usuário. */
const OWN_ERRORS = /^(Arquivo maior|Link inválido)/;
const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && OWN_ERRORS.test(error.message)
    ? error.message
    : fallback;

function formatSize(bytes: number | null): string | null {
  if (bytes === null) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024)
    return `${(bytes / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

/** Abre numa aba nova sem dar à página aberta acesso a esta (noopener). */
function openInNewTab(href: string) {
  const a = document.createElement("a");
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.click();
}

/** Anexos da tarefa: enviar arquivo (até 10 MB), adicionar link, abrir e remover. */
export function Attachments({ taskId }: { taskId: string }) {
  const { data, isPending, isError, refetch } = useAttachments(taskId);
  const mutation = useAttachmentMutation(taskId);
  const fileInput = useRef<HTMLInputElement>(null);
  const [addingLink, setAddingLink] = useState(false);
  const [uploading, setUploading] = useState(0);

  const upload = async (files: FileList | null) => {
    for (const file of Array.from(files ?? [])) {
      setUploading((n) => n + 1);
      try {
        await mutation.mutateAsync({ type: "upload", file });
        toast(`"${file.name}" anexado.`);
      } catch (error) {
        toast.error(
          `${file.name}: ${errorMessage(error, "não foi possível enviar o arquivo.")}`,
        );
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const open = async (row: AttachmentRow) => {
    try {
      openInNewTab(await attachmentUrl(row));
    } catch {
      toast.error("Não foi possível abrir o anexo.");
    }
  };

  const remove = (row: AttachmentRow) =>
    mutation.mutateAsync({ type: "remove", row }).then(
      () => toast("Anexo removido."),
      () => toast.error("Não foi possível remover o anexo."),
    );

  return (
    <div className="flex flex-col gap-3">
      {isPending ? (
        <p role="status" className="text-body-m text-on-surface-variant">
          Carregando anexos…
        </p>
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="text-body-m text-on-surface">
            Não foi possível carregar os anexos.
          </p>
          <Button variant="text" onClick={() => refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : data.length === 0 ? (
        <p className="text-body-m text-on-surface-variant">Nenhum anexo.</p>
      ) : (
        <ul className="flex flex-col" aria-label="Anexos">
          {data.map((row) => (
            <AttachmentItem
              key={row.id}
              row={row}
              onOpen={() => open(row)}
              onRemove={() => remove(row)}
            />
          ))}
        </ul>
      )}

      {uploading > 0 && (
        <p role="status" className="text-body-m text-on-surface-variant">
          Enviando…
        </p>
      )}

      {addingLink ? (
        <LinkForm
          onCancel={() => setAddingLink(false)}
          onSubmit={async (url, name) => {
            try {
              await mutation.mutateAsync({ type: "link", url, name });
              setAddingLink(false);
              return null;
            } catch (error) {
              return errorMessage(error, "Não foi possível salvar o link.");
            }
          }}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="outlined" onClick={() => fileInput.current?.click()}>
            <Icon name="upload_file" size={20} />
            Enviar arquivo
          </Button>
          <Button variant="outlined" onClick={() => setAddingLink(true)}>
            <Icon name="link" size={20} />
            Adicionar link
          </Button>
        </div>
      )}
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        aria-label="Arquivos para anexar"
        onChange={(e) => {
          const files = e.target.files;
          void upload(files).finally(() => {
            e.target.value = "";
          });
        }}
      />
      <p className="text-body-s text-on-surface-variant">
        Arquivos de até 10 MB.
      </p>
    </div>
  );
}

function AttachmentItem({
  row,
  onOpen,
  onRemove,
}: {
  row: AttachmentRow;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const isLink = row.kind === "link";
  const href = isLink ? safeLinkHref(row.storage_path_or_url) : null;
  const size = formatSize(row.size);

  return (
    <li className="flex min-h-12 items-center gap-2 py-1">
      <Icon
        name={isLink ? "link" : "attach_file"}
        size={20}
        className="shrink-0 text-on-surface-variant"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        {isLink ? (
          href ? (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="truncate text-body-l text-primary underline-offset-2 hover:underline"
            >
              {row.name}
            </a>
          ) : (
            // Endereço que não é http(s): só texto, nunca link clicável.
            <span className="truncate text-body-l text-on-surface">
              {row.name}
            </span>
          )
        ) : (
          <button
            type="button"
            onClick={onOpen}
            className="cursor-pointer truncate text-left text-body-l text-primary underline-offset-2 hover:underline"
          >
            {row.name}
          </button>
        )}
        {size && (
          <span className="text-body-s text-on-surface-variant">{size}</span>
        )}
      </div>
      {!isLink && (
        <Button
          variant="text"
          size="icon"
          className="text-on-surface-variant"
          onClick={onOpen}
        >
          <Icon name="open_in_new" label={`Abrir ${row.name}`} />
        </Button>
      )}
      <Button
        variant="text"
        size="icon"
        className="text-on-surface-variant"
        onClick={onRemove}
      >
        <Icon name="delete" label={`Remover anexo ${row.name}`} />
      </Button>
    </li>
  );
}

function LinkForm({
  onSubmit,
  onCancel,
}: {
  /** Devolve a mensagem de erro, ou null se salvou. */
  onSubmit: (url: string, name: string) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  return (
    <form
      noValidate
      className="flex flex-col gap-3 rounded-m3-md border border-outline-variant p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!url.trim()) {
          setError("Informe o endereço do link.");
          return;
        }
        setSaving(true);
        setError(await onSubmit(url, name));
        setSaving(false);
      }}
    >
      <Input
        aria-label="Endereço do link"
        placeholder="https://…"
        inputMode="url"
        autoFocus
        value={url}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          setUrl(e.target.value);
          setError(null);
        }}
      />
      <Input
        aria-label="Nome do link (opcional)"
        placeholder="Nome (opcional)"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      {error && (
        <p role="alert" className="text-body-s text-error">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="text" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" variant="tonal" disabled={saving}>
          Salvar link
        </Button>
      </div>
    </form>
  );
}
