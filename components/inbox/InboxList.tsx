"use client";

import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale/pt-BR";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ProcessInboxItem } from "@/components/ai/ProcessInboxItem";
import { useToday } from "@/components/tasks/use-today";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  useInbox,
  useInboxMutation,
  usePreferences,
} from "@/lib/data/hooks";
import { inferSuggestedType, type InboxRow } from "@/lib/data/inbox";
import { todayInSaoPaulo } from "@/lib/domain/dates";
import { cn } from "@/lib/utils";

type FilterPeriod = "all" | "today" | "week" | "older";
type SortOrder = "recent" | "oldest";

/** Caixa de entrada: ideias novas, da mais recente para a mais antiga. */
export function InboxList() {
  const router = useRouter();
  const today = useToday();
  const selected = useSearchParams().get("processar");
  const { data: items = [], isPending, isError, refetch } = useInbox();
  const { data: preferences } = usePreferences();
  const mutate = useInboxMutation().mutate;

  const [filterPeriod, setFilterPeriod] = useState<FilterPeriod>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("recent");

  const showAiTips = preferences?.inboxAiTips ?? true;
  const staleDays = preferences?.staleInboxDays ?? 3;

  const discard = (item: InboxRow) => mutate({ type: "discard", id: item.id });

  const categorized = useMemo(() => {
    const [ty, tm, td] = today.split("-").map(Number);
    const nowMs = Date.UTC(ty, (tm || 1) - 1, td || 1, 23, 59, 59);
    const weekAgoMs = nowMs - 7 * 86_400_000;
    const staleThresholdMs = nowMs - staleDays * 86_400_000;

    const todayList: InboxRow[] = [];
    const weekList: InboxRow[] = [];
    const olderList: InboxRow[] = [];

    for (const item of items) {
      const createdDate = todayInSaoPaulo(new Date(item.created_at));
      const createdMs = Date.parse(item.created_at);
      if (createdDate === today) {
        todayList.push(item);
      }
      if (createdMs >= weekAgoMs) {
        weekList.push(item);
      }
      if (createdMs <= staleThresholdMs) {
        olderList.push(item);
      }
    }

    const base =
      filterPeriod === "today"
        ? todayList
        : filterPeriod === "week"
          ? weekList
          : filterPeriod === "older"
            ? olderList
            : items;

    const sorted = [...base].sort((a, b) => {
      const diff = Date.parse(b.created_at) - Date.parse(a.created_at);
      return sortOrder === "recent" ? diff : -diff;
    });

    return {
      allCount: items.length,
      todayCount: todayList.length,
      weekCount: weekList.length,
      olderCount: olderList.length,
      staleThresholdMs,
      sorted,
    };
  }, [items, today, staleDays, filterPeriod, sortOrder]);

  return (
    <section className="flex-1 min-w-0 w-full rounded-[30px] border border-black/5 bg-[#fafbf8] p-6 sm:p-[26px] shadow-2xs flex flex-col gap-5">
      {/* Cabeçalho Linha 1: Título "Itens" e Ordenação */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-[22px] font-medium tracking-tight text-[#191c18]">
          Itens
        </h2>

        <button
          type="button"
          onClick={() =>
            setSortOrder((prev) => (prev === "recent" ? "oldest" : "recent"))
          }
          className="inline-flex items-center gap-2 rounded-full bg-[#f0f1ed] px-3.5 py-1.5 text-xs font-medium text-[#191c18] hover:bg-[#e4e6e0] transition-colors cursor-pointer"
        >
          <Icon name="filter_list" size={20} />
          <span>
            {sortOrder === "recent" ? "Mais recentes" : "Mais antigos"}
          </span>
          <Icon name="expand_more" size={20} className="text-[#777b74]" />
        </button>
      </div>

      {/* Cabeçalho Linha 2: Pílulas de Filtro de Tempo */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", label: `Todos · ${categorized.allCount}` },
            { id: "today", label: `Hoje · ${categorized.todayCount}` },
            { id: "week", label: `Esta semana · ${categorized.weekCount}` },
            { id: "older", label: `Mais antigos · ${categorized.olderCount}` },
          ] as const
        ).map((pill) => {
          const active = filterPeriod === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilterPeriod(pill.id)}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                active
                  ? "bg-[#191c18] text-white"
                  : "bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
              )}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* Estado de erro de carregamento do banco */}
      {isError && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-body-l text-error">
            Não foi possível carregar a caixa de entrada.
          </p>
          <Button variant="tonal" onClick={() => void refetch()}>
            Tentar de novo
          </Button>
        </div>
      )}

      {/* Estado vazio */}
      {!isPending && !isError && categorized.sorted.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[22px] bg-white p-10 text-center border border-black/5">
          <Icon name="inbox" size={40} className="text-[#777b74]" />
          <p className="text-sm font-semibold text-[#191c18]">
            {items.length === 0
              ? "Caixa em dia"
              : "Nenhum item neste período"}
          </p>
          <p className="text-xs text-[#777b74]">
            {items.length === 0
              ? "Tudo o que você capturar aparece aqui para organizar depois."
              : "Tente alternar o filtro para Todos."}
          </p>
        </div>
      )}

      {/* Lista de Itens Reais do Banco */}
      {!isPending && !isError && categorized.sorted.length > 0 && (
        <ul className="flex flex-col gap-3.5">
          {categorized.sorted.map((item) => {
            const isSelected = item.id === selected;
            const [firstLine, ...restLines] = item.text.split("\n");
            const subtitle = restLines.join("\n").trim();
            const suggested = inferSuggestedType(item);
            const isOld =
              Date.parse(item.created_at) <= categorized.staleThresholdMs;

            const iconName =
              suggested === "project"
                ? "lightbulb"
                : suggested === "note"
                  ? "description"
                  : "check_circle";

            return (
              <li
                key={item.id}
                aria-current={isSelected ? "true" : undefined}
                className={cn(
                  "flex flex-col gap-4 rounded-[22px] bg-white p-5 transition-all",
                  isSelected
                    ? "border-[1.5px] border-[#191c18] shadow-sm"
                    : "border border-black/5 shadow-2xs",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f0f1ed] text-[#191c18]">
                      <Icon name={iconName} size={20} />
                    </span>
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <p className="text-[15px] font-semibold text-[#191c18] break-words whitespace-pre-wrap">
                        {firstLine}
                      </p>
                      {subtitle && (
                        <p className="text-xs text-[#777b74] break-words whitespace-pre-wrap">
                          {subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => discard(item)}
                    aria-label="Descartar item"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] cursor-pointer"
                  >
                    <Icon name="more_vert" size={20} />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pl-12">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <time
                      dateTime={item.created_at}
                      className={cn(
                        "inline-flex items-center gap-1 text-xs",
                        isOld
                          ? "font-medium text-[#8a5a00]"
                          : "text-[#777b74]",
                      )}
                    >
                      <Icon name="schedule" size={20} />
                      {formatDistanceToNow(new Date(item.created_at), {
                        addSuffix: true,
                        locale: ptBR,
                      })}
                    </time>

                    {showAiTips && suggested === "project" && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d7effa] px-2.5 py-0.5 text-[11px] font-medium text-[#143d52]">
                        <Icon name="call_split" size={20} />
                        <span>Parece um projeto</span>
                      </span>
                    )}

                    {showAiTips && suggested === "task" && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e6f5d0] px-2.5 py-0.5 text-[11px] font-medium text-[#284210]">
                        <Icon name="check_circle" size={20} />
                        <span>Parece uma tarefa</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => discard(item)}
                      className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-[#191c18] hover:bg-[#f0f1ed] transition-colors cursor-pointer"
                    >
                      <Icon name="delete" size={20} />
                      <span>Descartar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        router.push(
                          isSelected ? "/caixa" : `/caixa?processar=${item.id}`,
                        )
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-colors cursor-pointer",
                        isSelected
                          ? "bg-[#f0f1ed] text-[#777b74]"
                          : "bg-[#191c18] text-white shadow-xs hover:bg-black",
                      )}
                    >
                      <Icon
                        name="auto_awesome"
                        size={20}
                        className={isSelected ? "text-[#777b74]" : "text-white"}
                      />
                      <span>Processar</span>
                    </button>
                  </div>
                </div>

                {isSelected && (
                  <ProcessInboxItem
                    key={item.id}
                    item={item}
                    onClose={() => router.replace("/caixa")}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
