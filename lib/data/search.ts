import { must, type Sb } from "./mappers";

export type SearchKind = "project" | "task" | "inbox";

export type SearchResult = { kind: SearchKind; id: string; title: string };

/** Tamanho mínimo do texto (aparado) para buscar. */
export const MIN_SEARCH_LENGTH = 2;

/** Ordem dos grupos na lista de resultados. */
export const SEARCH_KINDS: readonly SearchKind[] = ["project", "task", "inbox"];

const KINDS = new Set<string>(SEARCH_KINDS);

/**
 * Busca em projetos, tarefas e ideias da caixa (`search_all`: sem acento, com
 * radical em português). Texto curto demais devolve lista vazia, sem consulta.
 */
export async function searchAll(sb: Sb, q: string): Promise<SearchResult[]> {
  const text = q.trim();
  if (text.length < MIN_SEARCH_LENGTH) return [];
  const rows = must(await sb.rpc("search_all", { q: text }));
  return rows
    .filter((row) => KINDS.has(row.kind))
    .map((row) => ({
      kind: row.kind as SearchKind,
      id: row.id,
      title: row.title,
    }));
}

/** Agrupa na ordem projetos, tarefas, ideias (a relevância se mantém dentro de cada grupo). */
export function groupResults(
  results: SearchResult[],
): { kind: SearchKind; items: SearchResult[] }[] {
  return SEARCH_KINDS.map((kind) => ({
    kind,
    items: results.filter((r) => r.kind === kind),
  })).filter((group) => group.items.length > 0);
}
