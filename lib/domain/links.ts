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

/**
 * Guarda da renderização: o `href` só sai para endereço absoluto http(s), já no
 * formato canônico do parser de URL (o mesmo que o navegador usa). Qualquer
 * outra coisa (`javascript:`, `data:`, relativo, lixo) devolve null e o link é
 * mostrado como texto, venha de onde vier a linha do banco.
 */
export function safeLinkHref(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  return parsed.protocol === "http:" || parsed.protocol === "https:"
    ? parsed.href
    : null;
}

/** Texto do link: o nome dado ou, sem nome, o domínio (sem `www.`). */
export function linkLabel(link: { url: string; label: string | null }): string {
  if (link.label?.trim()) return link.label.trim();
  try {
    return new URL(link.url).hostname.replace(/^www\./, "") || link.url;
  } catch {
    return link.url;
  }
}
