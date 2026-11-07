import { monthRangeInSaoPaulo } from "@/lib/domain/dates";
import { must, type Sb } from "./mappers";

/** Limite do Storage no plano gratuito do Supabase (TRD §9). */
export const STORAGE_LIMIT_BYTES = 1024 ** 3;

export type AiUsage = { calls: number; byProvider: Record<string, number> };

/**
 * Chamadas de IA do mês corrente (America/Sao_Paulo) por provedor. A contagem
 * é feita no banco (`ai_usage_month`), então nenhum limite de linhas do
 * PostgREST corta o resultado.
 */
export async function aiUsageThisMonth(
  sb: Sb,
  now: Date = new Date(),
): Promise<AiUsage> {
  const { start, end } = monthRangeInSaoPaulo(now);
  const rows = must(
    await sb.rpc("ai_usage_month", { p_from: start, p_to: end }),
  );
  const byProvider: Record<string, number> = {};
  let calls = 0;
  for (const row of rows) {
    byProvider[row.provider] = Number(row.calls);
    calls += Number(row.calls);
  }
  return { calls, byProvider };
}

/** Bytes dos arquivos anexados (soma de `attachments.size`; links não contam). */
export async function storageUsedBytes(sb: Sb): Promise<number> {
  return Number(must(await sb.rpc("storage_used_bytes")));
}
