import { describe, expect, it } from "vitest";
import { todayInSaoPaulo, weekRange } from "@/lib/domain/dates";

describe("todayInSaoPaulo", () => {
  it("22h30 em Brasília ainda é o dia anterior ao UTC", () => {
    expect(todayInSaoPaulo(new Date("2026-11-07T01:30:00Z"))).toBe("2026-11-06");
  });

  it("23h em Brasília ainda é o dia corrente", () => {
    expect(todayInSaoPaulo(new Date("2026-11-07T02:00:00Z"))).toBe("2026-11-06");
  });

  it("meia-noite em Brasília vira o dia", () => {
    expect(todayInSaoPaulo(new Date("2026-11-07T03:00:00Z"))).toBe("2026-11-07");
  });
});

describe("weekRange", () => {
  it("domingo pertence à semana iniciada na segunda", () => {
    expect(weekRange("2026-11-08")).toEqual({ start: "2026-11-02", end: "2026-11-08" });
  });

  it("segunda abre a semana", () => {
    expect(weekRange("2026-11-02")).toEqual({ start: "2026-11-02", end: "2026-11-08" });
  });

  it("atravessa a virada de mês e de ano", () => {
    expect(weekRange("2026-12-31")).toEqual({ start: "2026-12-28", end: "2027-01-03" });
  });
});
