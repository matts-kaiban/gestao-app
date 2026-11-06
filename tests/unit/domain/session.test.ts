import { describe, expect, it } from "vitest";
import { SESSION_IDLE_MS, sessionState } from "@/lib/domain/session";

const now = new Date("2026-11-04T15:00:00.000Z");
const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();

describe("sessionState", () => {
  it("expira com última atividade há 2h01 e usa a última atividade como fim", () => {
    const last = ago(121);
    expect(sessionState({ startedAt: ago(300), lastActivityAt: last, endedAt: null }, now)).toEqual({
      open: false,
      expired: true,
      endedAt: last,
    });
  });

  it("fica aberta com última atividade há 1h59", () => {
    expect(sessionState({ startedAt: ago(300), lastActivityAt: ago(119), endedAt: null }, now)).toEqual({
      open: true,
      expired: false,
      endedAt: null,
    });
  });

  it("expira exatamente em 2h", () => {
    expect(SESSION_IDLE_MS).toBe(7_200_000);
    expect(sessionState({ startedAt: ago(300), lastActivityAt: ago(120), endedAt: null }, now).expired).toBe(true);
  });

  it("sessão já encerrada permanece encerrada, sem expirar", () => {
    const ended = ago(10);
    expect(sessionState({ startedAt: ago(300), lastActivityAt: ago(200), endedAt: ended }, now)).toEqual({
      open: false,
      expired: false,
      endedAt: ended,
    });
  });
});
