"use client";

import { useEffect } from "react";
import { useExpireStaleSessions } from "@/lib/data/hooks";

/**
 * Fecha as sessões paradas há 2 h (no horário da última atividade) quando o
 * app abre e sempre que a aba ou o app volta ao primeiro plano (P6).
 */
export function SessionWatcher() {
  const { mutate } = useExpireStaleSessions();

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") mutate();
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [mutate]);

  return null;
}
