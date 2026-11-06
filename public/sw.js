// Service worker mínimo: só torna o app instalável (PWA).
// De propósito NÃO guarda nada em cache: páginas autenticadas, /api e dados do
// Supabase nunca ficam salvos no aparelho, e o app sempre mostra o que está no servidor.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Sem respondWith: o navegador segue a requisição normal (passagem direta).
self.addEventListener("fetch", () => {});
