const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** "1,5 KB", "10 MB", "1 GB": unidades de 1024, até 2 casas e vírgula decimal. */
export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: unit === 0 ? 0 : 2,
  }).format(value);
  return `${text} ${UNITS[unit]}`;
}

/** `used` em relação a `limit`, de 0 a 100 (nunca passa disso). */
export function usagePercent(used: number, limit: number): number {
  if (limit <= 0) return 0;
  return Math.min(100, Math.max(0, (used / limit) * 100));
}
