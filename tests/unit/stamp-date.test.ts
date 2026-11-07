import { afterEach, describe, expect, it, vi } from "vitest";
import { stampDate } from "@/lib/data/today";

describe("stampDate (dia da ação do Hoje)", () => {
  afterEach(() => vi.useRealTimers());

  it("carimba o dia de Brasília do momento da ação, mesmo com o processo em UTC", () => {
    const before = stampDate({ type: "hide" }, new Date("2026-11-07T02:59:00Z"));
    const after = stampDate({ type: "hide" }, new Date("2026-11-07T03:01:00Z"));
    expect(before).toEqual({ type: "hide", date: "2026-11-06" });
    expect(after).toEqual({ type: "hide", date: "2026-11-07" });
  });

  it("sem data explícita usa o relógio atual", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-07T03:30:00Z"));
    expect(stampDate({ a: 1 }).date).toBe("2026-11-07");
  });
});
