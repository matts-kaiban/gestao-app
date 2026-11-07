import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { msUntilNextSaoPauloMidnight, watchToday } from "@/components/tasks/use-today";

/** Janela e documento falsos: só os eventos que o relógio do Hoje escuta. */
function fakeEnv() {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  return { win, doc };
}

describe("virada de dia do Hoje", () => {
  const originalTz = process.env.TZ;

  beforeEach(() => {
    // Servidor/processo em UTC, como na Vercel.
    process.env.TZ = "UTC";
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  it("às 23h59 de Brasília ainda é o dia corrente; depois da meia-noite, ao voltar o foco, vira o próximo", () => {
    // 23:59 em São Paulo (UTC-3) de 06/11 = 02:59Z de 07/11.
    vi.setSystemTime(new Date("2026-11-07T02:59:00Z"));
    const { win, doc } = fakeEnv();
    const seen: string[] = [];
    const stop = watchToday((d) => seen.push(d), win, doc);

    win.dispatchEvent(new Event("focus"));
    expect(seen.at(-1)).toBe("2026-11-06");

    // Cruza a meia-noite de Brasília (03:00Z) com a aba parada.
    vi.setSystemTime(new Date("2026-11-07T03:01:00Z"));
    win.dispatchEvent(new Event("focus"));
    expect(seen.at(-1)).toBe("2026-11-07");
    stop();
  });

  it("voltar a ficar visível também recalcula; escondida não", () => {
    vi.setSystemTime(new Date("2026-11-07T03:01:00Z"));
    const { win, doc } = fakeEnv();
    const seen: string[] = [];
    const stop = watchToday((d) => seen.push(d), win, doc);

    doc.hidden = true;
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(seen).toEqual([]);

    doc.hidden = false;
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(seen).toEqual(["2026-11-07"]);
    stop();
  });

  it("sem foco nenhum, o timer vira o dia na meia-noite de Brasília e rearma para a seguinte", () => {
    vi.setSystemTime(new Date("2026-11-07T02:59:00Z")); // 23:59 em SP
    const { win, doc } = fakeEnv();
    const seen: string[] = [];
    const stop = watchToday((d) => seen.push(d), win, doc);

    vi.advanceTimersByTime(30_000);
    expect(seen).toEqual([]);
    vi.advanceTimersByTime(31_000); // passou das 03:00Z
    expect(seen).toEqual(["2026-11-07"]);

    vi.advanceTimersByTime(24 * 60 * 60 * 1000); // rearmado: próxima meia-noite
    expect(seen).toEqual(["2026-11-07", "2026-11-08"]);
    stop();
    vi.advanceTimersByTime(48 * 60 * 60 * 1000);
    expect(seen).toHaveLength(2);
  });

  it("msUntilNextSaoPauloMidnight", () => {
    expect(msUntilNextSaoPauloMidnight(new Date("2026-11-07T02:59:00Z"))).toBe(60_000);
    expect(msUntilNextSaoPauloMidnight(new Date("2026-11-07T03:00:00Z"))).toBe(86_400_000);
  });

  it("depois de parar, não escuta mais", () => {
    vi.setSystemTime(new Date("2026-11-07T03:01:00Z"));
    const { win, doc } = fakeEnv();
    const seen: string[] = [];
    watchToday((d) => seen.push(d), win, doc)();
    win.dispatchEvent(new Event("focus"));
    expect(seen).toEqual([]);
  });
});
