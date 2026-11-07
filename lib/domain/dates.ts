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

function utcMs(date: string): number {
  const { y, m, d } = parseYmd(date);
  return Date.UTC(y, m - 1, d);
}

function formatPtBr(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: "UTC" }).format(
    new Date(utcMs(date)),
  );
}

/** "3 de nov." */
export function shortDate(date: string): string {
  return formatPtBr(date, { day: "numeric", month: "short" });
}

/** "Hoje", "Amanhã" ou "segunda-feira, 9 de novembro". */
export function dayLabel(date: string, today: string): string {
  const diffDays = Math.round((utcMs(date) - utcMs(today)) / 86_400_000);
  if (diffDays === 0) return "Hoje";
  if (diffDays === 1) return "Amanhã";
  return formatPtBr(date, { weekday: "long", day: "numeric", month: "long" });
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
