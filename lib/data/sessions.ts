import type { Tables } from "@/lib/supabase/database.types";
import { nextTask } from "@/lib/domain/next-task";
import { sessionState, SESSION_IDLE_MS } from "@/lib/domain/session";
import { check, must, toDomainStage, toDomainTask, TASK_COLUMNS, type ResumeNoteRow, type Sb } from "./mappers";

export type SessionRow = Tables<"work_sessions">;

/** Violação de índice único do Postgres (a sessão aberta de outro dispositivo). */
const UNIQUE_VIOLATION = "23505";

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === UNIQUE_VIOLATION
  );
}

function stateOf(row: SessionRow, now: Date) {
  return sessionState(
    {
      startedAt: row.started_at,
      lastActivityAt: row.last_activity_at,
      endedAt: row.ended_at,
    },
    now,
  );
}

/** A sessão aberta do usuário (no máximo uma, garantido pelo banco) ou null. */
export async function getOpenSession(sb: Sb): Promise<SessionRow | null> {
  const rows = must(
    await sb.from("work_sessions").select("*").is("ended_at", null).limit(1),
  );
  return rows[0] ?? null;
}

/** Encerra agora a sessão (só se ainda estiver aberta). null = já estava encerrada. */
async function closeSession(
  sb: Sb,
  id: string,
  endedAt: string,
): Promise<SessionRow | null> {
  const rows = must(
    await sb
      .from("work_sessions")
      .update({ ended_at: endedAt })
      .eq("id", id)
      .is("ended_at", null)
      .select("*"),
  );
  return rows[0] ?? null;
}

/**
 * Abre uma sessão no projeto. Se havia outra aberta (de qualquer projeto), ela
 * é encerrada antes e devolvida em `closedPrevious` para a tela pedir a nota.
 * Continuar no mesmo projeto reaproveita a sessão aberta. Uma sessão aberta que
 * já passou de 2 h sem atividade é fechada no horário da última atividade, sem
 * pedir nota (a central avisa depois).
 */
export async function startSession(
  sb: Sb,
  projectId: string,
  now: Date = new Date(),
): Promise<{ session: SessionRow; closedPrevious: SessionRow | null }> {
  let closedPrevious: SessionRow | null = null;

  const current = await getOpenSession(sb);
  if (current) {
    const state = stateOf(current, now);
    if (state.open && current.project_id === projectId) {
      await touchSession(sb, projectId, now);
      return { session: current, closedPrevious: null };
    }
    const closed = await closeSession(
      sb,
      current.id,
      state.expired ? current.last_activity_at : now.toISOString(),
    );
    if (state.open) closedPrevious = closed;
  }

  for (let attempt = 0; ; attempt++) {
    const { data, error } = await sb
      .from("work_sessions")
      .insert({
        project_id: projectId,
        started_at: now.toISOString(),
        last_activity_at: now.toISOString(),
      })
      .select("*")
      .single();
    if (!error) return { session: data, closedPrevious };
    // Outro dispositivo abriu uma sessão neste meio tempo: encerra e tenta de novo (1 vez).
    if (!isUniqueViolation(error) || attempt > 0) throw error;
    const other = await getOpenSession(sb);
    if (other) {
      const closed = await closeSession(sb, other.id, now.toISOString());
      closedPrevious ??= closed;
    }
  }
}

/**
 * Marca atividade no projeto: atualiza `last_activity_at` da sessão aberta dele.
 * Uma sessão que já expirou não é reanimada (quem fecha é `expireStaleSessions`).
 */
export async function touchSession(
  sb: Sb,
  projectId: string,
  now: Date = new Date(),
): Promise<void> {
  const cutoff = new Date(now.getTime() - SESSION_IDLE_MS).toISOString();
  check(
    await sb
      .from("work_sessions")
      .update({ last_activity_at: now.toISOString() })
      .eq("project_id", projectId)
      .is("ended_at", null)
      .gt("last_activity_at", cutoff),
  );
}

/**
 * `touchSession` que nunca falha nem espera: erros vão para o console. É o que
 * as mutações de tarefa usam, para o registro de atividade nunca atrapalhar o
 * que a pessoa fez.
 */
export function touchSessionQuietly(
  sb: Sb,
  projectId: string | null | undefined,
): void {
  if (!projectId) return;
  void (async () => {
    try {
      await touchSession(sb, projectId);
    } catch (error) {
      console.warn("[sessão] não foi possível marcar atividade", error);
    }
  })();
}

/** Próxima tarefa do projeto (override manual, senão a regra do domínio). */
async function nextTaskIdOf(sb: Sb, projectId: string): Promise<string | null> {
  const [stages, tasks, override] = await Promise.all([
    sb.from("stages").select("*").eq("project_id", projectId).order("position"),
    sb.from("tasks").select(TASK_COLUMNS).eq("project_id", projectId),
    sb
      .from("next_task_overrides")
      .select("task_id")
      .eq("project_id", projectId)
      .maybeSingle(),
  ]);
  if (override.error) throw override.error;
  const next = nextTask(
    must(stages).map(toDomainStage),
    must(tasks).map(toDomainTask),
    override.data?.task_id,
  );
  return next?.id ?? null;
}

/**
 * Encerra a sessão (se ainda estiver aberta). Com nota não vazia, grava a nota
 * de retomada com a próxima tarefa calculada agora. Também serve para escrever
 * a nota de uma sessão já encerrada (troca de projeto, banner da central).
 */
export async function endSession(
  sb: Sb,
  sessionId: string,
  note?: string,
): Promise<void> {
  const session = must(
    await sb.from("work_sessions").select("*").eq("id", sessionId).single(),
  );
  // Sessão que já estava parada há 2 h termina na última atividade, não agora.
  const now = new Date();
  const state = stateOf(session, now);
  await closeSession(
    sb,
    sessionId,
    state.expired ? session.last_activity_at : now.toISOString(),
  );

  const text = note?.trim();
  if (!text) return;
  check(
    await sb.from("resume_notes").insert({
      project_id: session.project_id,
      session_id: session.id,
      text,
      next_task_id: await nextTaskIdOf(sb, session.project_id),
    }),
  );
}

/**
 * Nota avulsa no diário do projeto (botão "Nova nota"), fora de uma sessão.
 * Guarda a próxima tarefa de agora, como a nota de fim de sessão.
 */
export async function createResumeNote(
  sb: Sb,
  projectId: string,
  text: string,
): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;
  check(
    await sb.from("resume_notes").insert({
      project_id: projectId,
      text: trimmed,
      next_task_id: await nextTaskIdOf(sb, projectId),
    }),
  );
}

/** Troca o texto de uma nota do diário. */
export async function updateResumeNote(
  sb: Sb,
  id: string,
  text: string,
): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;
  check(await sb.from("resume_notes").update({ text: trimmed }).eq("id", id));
}

/** Apaga uma nota do diário. */
export async function deleteResumeNote(sb: Sb, id: string): Promise<void> {
  check(await sb.from("resume_notes").delete().eq("id", id));
}

/** Fecha as sessões abertas sem atividade há 2 h, com `ended_at = last_activity_at`. */
export async function expireStaleSessions(
  sb: Sb,
  now: Date,
): Promise<SessionRow[]> {
  const open = must(
    await sb.from("work_sessions").select("*").is("ended_at", null),
  );
  const closed: SessionRow[] = [];
  for (const row of open) {
    if (!stateOf(row, now).expired) continue;
    const rows = must(
      await sb
        .from("work_sessions")
        .update({ ended_at: row.last_activity_at })
        .eq("id", row.id)
        .is("ended_at", null)
        // Outro dispositivo pode ter mexido no projeto agora há pouco.
        .eq("last_activity_at", row.last_activity_at)
        .select("*"),
    );
    closed.push(...rows);
  }
  return closed;
}

/**
 * A última sessão encerrada do projeto, se ela ficou sem nota (a nota mais
 * recente é anterior ao fim dela e não é dela); senão null.
 */
export async function findSessionWithoutNote(
  sb: Sb,
  projectId: string,
): Promise<SessionRow | null> {
  const [sessions, notes] = await Promise.all([
    sb
      .from("work_sessions")
      .select("*")
      .eq("project_id", projectId)
      .not("ended_at", "is", null)
      .order("ended_at", { ascending: false })
      .limit(1),
    sb
      .from("resume_notes")
      .select("id, session_id, created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  const session = must(sessions)[0];
  if (!session) return null;
  const note = must(notes)[0];
  if (!note) return session;
  if (note.session_id === session.id) return null;
  return Date.parse(note.created_at) < Date.parse(session.ended_at!)
    ? session
    : null;
}

/** `true` se a última sessão encerrada do projeto ficou sem nota. */
export async function projectNeedsNote(
  sb: Sb,
  projectId: string,
): Promise<boolean> {
  return (await findSessionWithoutNote(sb, projectId)) !== null;
}

/**
 * Diário do projeto (P7): notas da mais nova para a mais antiga. Pede uma a
 * mais que o limite para a tela saber se há "ver mais".
 */
export async function listResumeNotes(
  sb: Sb,
  projectId: string,
  limit: number,
): Promise<{ notes: ResumeNoteRow[]; hasMore: boolean }> {
  const rows = must(
    await sb
      .from("resume_notes")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(limit + 1),
  );
  return { notes: rows.slice(0, limit), hasMore: rows.length > limit };
}
