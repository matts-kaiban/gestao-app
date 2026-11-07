import { describe, expect, it } from "vitest";
import { monthRangeInSaoPaulo } from "@/lib/domain/dates";
import { formatBytes, usagePercent } from "@/lib/format";

describe("monthRangeInSaoPaulo (mês de uso em Brasília)", () => {
  it("1º de novembro 00:00 em Brasília (03:00 UTC) já é novembro", () => {
    const range = monthRangeInSaoPaulo(new Date("2026-11-01T03:00:00Z"));
    expect(range).toEqual({
      start: "2026-11-01T03:00:00.000Z",
      end: "2026-12-01T03:00:00.000Z",
    });
  });

  it("31/10 às 23:59 em Brasília (02:59 UTC de 1/11) ainda é outubro", () => {
    const range = monthRangeInSaoPaulo(new Date("2026-11-01T02:59:00Z"));
    expect(range).toEqual({
      start: "2026-10-01T03:00:00.000Z",
      end: "2026-11-01T03:00:00.000Z",
    });
  });

  it("virada de ano: dezembro termina em 1º de janeiro", () => {
    const range = monthRangeInSaoPaulo(new Date("2026-12-15T12:00:00Z"));
    expect(range).toEqual({
      start: "2026-12-01T03:00:00.000Z",
      end: "2027-01-01T03:00:00.000Z",
    });
  });
});

describe("formatBytes", () => {
  it("usa B, KB, MB e GB com vírgula decimal", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("1,5 KB");
    expect(formatBytes(10 * 1024 * 1024)).toBe("10 MB");
    expect(formatBytes(1024 ** 3)).toBe("1 GB");
    expect(formatBytes(1.25 * 1024 ** 3)).toBe("1,25 GB");
  });
});

describe("usagePercent", () => {
  it("limita entre 0 e 100", () => {
    expect(usagePercent(0, 100)).toBe(0);
    expect(usagePercent(50, 100)).toBe(50);
    expect(usagePercent(500, 100)).toBe(100);
    expect(usagePercent(-1, 100)).toBe(0);
  });
});
