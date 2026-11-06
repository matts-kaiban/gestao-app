"use client";

import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale/pt-BR";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useInbox, useInboxMutation } from "@/lib/data/hooks";
import type { InboxRow } from "@/lib/data/inbox";
import { cn } from "@/lib/utils";

/** Caixa de entrada: ideias novas, da mais recente para a mais antiga. */
export function InboxList() {
  const router = useRouter();
  const selected = useSearchParams().get("processar");
  const { data: items, isPending, isError, refetch } = useInbox();
  const mutate = useInboxMutation().mutate;

  const discard = (item: InboxRow) => {
    mutate(
      { type: "discard", id: item.id },
      {
        onSuccess: () =>
          toast("Ideia descartada", {
            action: {
              label: "Desfazer",
              onClick: () => mutate({ type: "restore", id: item.id }),
            },
          }),
        onError: () => toast.error("Não foi possível descartar a ideia."),
      },
    );
  };

  if (isPending)
    return (
      <p role="status" className="text-body-l text-on-surface-variant">
        Carregando a caixa de entrada…
      </p>
    );

  if (isError)
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body-l text-error">
          Não foi possível carregar a caixa de entrada.
        </p>
        <Button variant="tonal" onClick={() => void refetch()}>
          Tentar de novo
        </Button>
      </div>
    );

  if (items.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 py-16 text-center">
        <Icon name="inbox" size={40} className="text-on-surface-variant" />
        <p className="text-title-m">Caixa vazia</p>
        <p className="text-body-m text-on-surface-variant">
          Use o botão Capturar para anotar uma ideia antes que ela escape.
        </p>
      </div>
    );

  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li
          key={item.id}
          aria-current={item.id === selected ? "true" : undefined}
          className={cn(
            "flex flex-col gap-3 rounded-m3-md p-4",
            item.id === selected
              ? "bg-secondary-container text-on-secondary-container"
              : "bg-surface-container-low text-on-surface",
          )}
        >
          <p className="text-body-l break-words whitespace-pre-wrap">
            {item.text}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <time
              dateTime={item.created_at}
              className="text-body-s text-on-surface-variant"
            >
              {formatDistanceToNow(new Date(item.created_at), {
                addSuffix: true,
                locale: ptBR,
              })}
            </time>
            <div className="flex gap-2">
              <Button variant="text" onClick={() => discard(item)}>
                <Icon name="delete" size={20} />
                Descartar
              </Button>
              <Button
                variant="tonal"
                onClick={() => router.push(`/caixa?processar=${item.id}`)}
              >
                <Icon name="auto_awesome" size={20} />
                Processar
              </Button>
            </div>
          </div>
          {item.id === selected && (
            // Task 12 troca este aviso pelo processamento com IA.
            <p role="status" className="text-body-m">
              Em breve: o processamento com IA ainda está sendo preparado.
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
