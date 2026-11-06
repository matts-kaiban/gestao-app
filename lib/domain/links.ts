/**
 * Normaliza o endereço digitado para um link de apoio: sem esquema vira
 * `https://`; só http(s) é aceito. Devolve null se não for um endereço válido.
 */
export function normalizeLinkUrl(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text)
    ? text
    : `https://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
  return url.toString();
}

/** Texto do link: o nome dado ou, sem nome, o domínio (sem `www.`). */
export function linkLabel(link: { url: string; label: string | null }): string {
  if (link.label?.trim()) return link.label.trim();
  try {
    return new URL(link.url).hostname.replace(/^www\./, "");
  } catch {
    return link.url;
  }
}
