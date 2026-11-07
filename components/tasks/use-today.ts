"use client";

import { useEffect, useState } from "react";
import { fromZonedTime } from "date-fns-tz";
import { APP_TIME_ZONE, todayInSaoPaulo } from "@/lib/domain/dates";

/** Milissegundos até a próxima meia-noite de Brasília (mínimo 1 s, para nunca disparar em laço). */
export function msUntilNextSaoPauloMidnight(now: Date): number {
  const [y, m, d] = todayInSaoPaulo(now).split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  const midnight = fromZonedTime(`${next}T00:00:00`, APP_TIME_ZONE);
  return Math.max(1000, midnight.getTime() - now.getTime());
}

/**
 * Chama `onChange` com o "hoje" de Brasília quando o app volta ao foco, a aba
 * fica visível e na próxima meia-noite de Brasília (o timer é rearmado a cada
 * disparo). Assim uma lista deixada aberta de um dia para o outro passa para o
 * dia novo, mesmo sem foco. Devolve a função que para de escutar.
 */
export function watchToday(
  onChange: (today: string) => void,
  win: EventTarget,
  doc: EventTarget & { hidden: boolean },
  now: () => Date = () => new Date(),
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, msUntilNextSaoPauloMidnight(now()));
  };
  const refresh = () => {
    onChange(todayInSaoPaulo(now()));
    arm();
  };
  const onVisibility = () => {
    if (!doc.hidden) refresh();
  };
  win.addEventListener("focus", refresh);
  doc.addEventListener("visibilitychange", onVisibility);
  arm();
  return () => {
    clearTimeout(timer);
    win.removeEventListener("focus", refresh);
    doc.removeEventListener("visibilitychange", onVisibility);
  };
}

/** "Hoje" (YYYY-MM-DD, Brasília) no navegador, recalculado quando o app volta ao foco. */
export function useToday(): string {
  const [today, setToday] = useState(() => todayInSaoPaulo(new Date()));
  useEffect(() => watchToday(setToday, window, document), []);
  return today;
}
