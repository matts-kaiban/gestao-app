/** Linhas por página ao ler listas (o max-rows padrão do PostgREST é 1000). */
export const PAGE_SIZE = 1000;

type Page<T> = {
  data: T[] | null;
  error: unknown;
  count: number | null;
};

/**
 * Lê todas as linhas de uma consulta paginada até o total contado, para o
 * max-rows do PostgREST nunca cortar em silêncio. `page` recebe o intervalo
 * (inclusivo) e precisa pedir `count: "exact"` e uma ordem estável.
 */
export async function fetchAllPages<T>(
  page: (from: number, to: number) => PromiseLike<Page<T>>,
  pageSize: number = PAGE_SIZE,
): Promise<T[]> {
  const out: T[] = [];
  let total = Infinity;
  for (let from = 0; from < total; ) {
    const { data, error, count } = await page(from, from + pageSize - 1);
    if (error) throw error;
    if (count === null) throw new Error("O Supabase não devolveu a contagem");
    total = count;
    if (!data || data.length === 0) break;
    from += data.length;
    out.push(...data);
  }
  return out;
}
