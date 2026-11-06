"use client";

import { useEffect } from "react";

/** Registra o service worker (/sw.js) uma vez, só em produção. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // sem service worker o app funciona igual, só não é instalável
    });
  }, []);
  return null;
}
