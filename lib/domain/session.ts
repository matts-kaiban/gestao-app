/** Uma sessão de trabalho expira após 2 h sem atividade. */
export const SESSION_IDLE_MS = 7_200_000;

export function sessionState(
  s: { startedAt: string; lastActivityAt: string; endedAt: string | null },
  now: Date,
): { open: boolean; expired: boolean; endedAt: string | null } {
  if (s.endedAt !== null) return { open: false, expired: false, endedAt: s.endedAt };
  if (now.getTime() - new Date(s.lastActivityAt).getTime() >= SESSION_IDLE_MS) {
    return { open: false, expired: true, endedAt: s.lastActivityAt };
  }
  return { open: true, expired: false, endedAt: null };
}
