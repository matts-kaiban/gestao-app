"use client";

import { useEffect, useState } from "react";
import { todayInSaoPaulo } from "@/lib/domain/dates";

/**
 * Chama `onChange` com o "hoje" de Brasília sempre que o app volta ao foco ou a
 * aba fica visível. Assim uma lista deixada aberta de um dia para o outro
 * passa para o dia novo. Devolve a função que para de escutar.
 */
export function watchToday(
  onChange: (today: string) => void,
  win: EventTarget,
  doc: EventTarget & { hidden: boolean },
  now: () => Date = () => new Date(),
): () => void {
  const refresh = () => onChange(todayInSaoPaulo(now()));
  const onVisibility = () => {
    if (!doc.hidden) refresh();
  };
  win.addEventListener("focus", refresh);
  doc.addEventListener("visibilitychange", onVisibility);
  return () => {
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
