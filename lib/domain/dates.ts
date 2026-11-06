import { formatInTimeZone } from "date-fns-tz";

export const APP_TIME_ZONE = "America/Sao_Paulo";

/** "Hoje" (YYYY-MM-DD) em Brasília, independente do fuso da máquina/servidor. */
export function todayInSaoPaulo(now: Date): string {
  return formatInTimeZone(now, APP_TIME_ZONE, "yyyy-MM-dd");
}

function parseYmd(date: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Data inválida: ${date}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function formatUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Semana de segunda a domingo que contém a data. Aritmética em datas de calendário (UTC), sem deriva de fuso. */
export function weekRange(date: string): { start: string; end: string } {
  const { y, m, d } = parseYmd(date);
  const ms = Date.UTC(y, m - 1, d);
  const dow = new Date(ms).getUTCDay(); // 0 = domingo
  const fromMonday = (dow + 6) % 7;
  const dayMs = 24 * 60 * 60 * 1000;
  const start = ms - fromMonday * dayMs;
  return { start: formatUtc(start), end: formatUtc(start + 6 * dayMs) };
}
