"use client";

import { useId, useState } from "react";
import { toast } from "sonner";
import { EndSessionDialog } from "@/components/session/EndSessionDialog";
import { useOpenTaskDetail } from "@/components/tasks/TaskDetailProvider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import {
  useOpenSession,
  useProjectBundle,
  useResumeNotes,
  useStartSession,
} from "@/lib/data/hooks";
import type { SessionRow } from "@/lib/data/sessions";
import { APP_TIME_ZONE } from "@/lib/domain/dates";
import { nextTask } from "@/lib/domain/next-task";
import { sessionState } from "@/lib/domain/session";
import { cn } from "@/lib/utils";

const noteDate = new Intl.DateTimeFormat("pt-BR", {
  timeZone: APP_TIME_ZONE,
  dateStyle: "short",
  timeStyle: "short",
});

const sinceTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: APP_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

/** Notas por página do diário. */
const DIARY_PAGE_SIZE = 20;

/** Rola até a tarefa na lista e leva o foco para ela; false se ela não está na tela. */
function revealTask(taskId: string): boolean {
  const row = document.getElementById(`task-${taskId}`);
  if (!row) return false;
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  row.scrollIntoView({
    behavior: reduceMotion ? "auto" : "smooth",
    block: "center",
  });
  row.focus({ preventScroll: true });
  return true;
}

/**
 * Bloco "Onde você parou" (P4): a nota de retomada mais recente, a data dela e
 * a próxima tarefa (P5). "Continuar" abre a sessão de trabalho (P6) e leva até
 * a próxima tarefa; com a sessão aberta, mostra desde quando e o "Encerrar
 * sessão". Abaixo do card, o diário de notas (P7).
 */
export function ResumeCard({ projectId }: { projectId: string }) {
  const { data } = useProjectBundle(projectId);
  const { data: openSession } = useOpenSession();
  const start = useStartSession();
  const openDetail = useOpenTaskDetail();
  const [ending, setEnding] = useState(false);
  const [previous, setPrevious] = useState<SessionRow | null>(null);

  if (!data) return null;

  const note = data.latestNote;
  const next = nextTask(data.stages, data.tasks);
  const inSession =
    openSession &&
    openSession.project_id === projectId &&
    sessionState(
      {
        startedAt: openSession.started_at,
        lastActivityAt: openSession.last_activity_at,
        endedAt: openSession.ended_at,
      },
      new Date(),
    ).open
      ? openSession
      : null;

  const onContinue = async () => {
    try {
      const { closedPrevious } = await start.mutateAsync(projectId);
      // Trocou de projeto: pede a nota do projeto anterior (dá para pular).
      if (closedPrevious) setPrevious(closedPrevious);
    } catch {
      toast.error("Não foi possível iniciar a sessão.");
      return;
    }
    if (next && !revealTask(next.id)) openDetail?.(next.id);
  };

  return (
    <section aria-labelledby="resume-title" className="flex flex-col gap-2">
      <Card className="rounded-[30px] border border-black/5 bg-[#fafbf8] p-6 text-[#191c18] shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="resume-title" className="text-sm font-semibold text-[#191c18]">
            Onde você parou
          </h2>
          <p className="text-base font-medium text-[#191c18] break-words">
            {note ? note.text : "Nenhuma nota ainda"}
          </p>
          <p className="text-xs text-[#777b74]">
            {note && (
              <>Nota de {noteDate.format(new Date(note.created_at))} · </>
            )}
            {next ? (
              <>Próxima tarefa: “{next.title}”</>
            ) : (
              "Nenhuma tarefa aberta"
            )}
          </p>
          {inSession && (
            <p
              data-testid="session-chip"
              className="mt-1 inline-flex h-8 items-center gap-2 self-start rounded-full bg-[#e6f4ea] px-3 text-xs font-semibold text-[#35815a]"
            >
              <Icon name="play_arrow" size={20} />
              Em sessão desde{" "}
              {sinceTime.format(new Date(inSession.started_at))}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-center">
          {inSession && (
            <Button variant="outlined" onClick={() => setEnding(true)}>
              <Icon name="stop_circle" size={20} />
              Encerrar sessão
            </Button>
          )}
          <Button
            onClick={onContinue}
            disabled={start.isPending}
            className="rounded-full bg-[#191c18] text-white hover:bg-black"
          >
            <Icon name="play_arrow" size={20} />
            Continuar
          </Button>
        </div>
      </Card>

      <NotesDiary projectId={projectId} />

      {inSession && (
        <EndSessionDialog
          open={ending}
          onOpenChange={setEnding}
          sessionId={inSession.id}
          projectId={projectId}
        />
      )}
      {previous && (
        <EndSessionDialog
          open
          onOpenChange={(open) => !open && setPrevious(null)}
          sessionId={previous.id}
          projectId={previous.project_id}
          alreadyEnded
          title="Sessão anterior encerrada"
        />
      )}
    </section>
  );
}

/** Diário do projeto (P7): notas passadas, da mais nova para a mais antiga. */
function NotesDiary({ projectId }: { projectId: string }) {
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(DIARY_PAGE_SIZE);
  const listId = useId();
  const { data, isPending, isError } = useResumeNotes(
    projectId,
    limit,
    expanded,
  );

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="text"
        className="self-start"
        aria-expanded={expanded}
        aria-controls={listId}
        onClick={() => setExpanded((value) => !value)}
      >
        <Icon
          name="expand_more"
          size={20}
          className={cn(
            "transition-transform duration-(--md-sys-motion-duration-short4) ease-standard",
            expanded && "rotate-180",
          )}
        />
        Diário de notas
      </Button>
      <div id={listId} hidden={!expanded}>
        {expanded && isPending && (
          <p role="status" className="text-body-m text-on-surface-variant">
            Carregando notas…
          </p>
        )}
        {expanded && isError && (
          <p role="alert" className="text-body-m text-error">
            Não foi possível carregar o diário.
          </p>
        )}
        {expanded && data && data.notes.length === 0 && (
          <p className="text-body-m text-on-surface-variant">
            Nenhuma nota ainda.
          </p>
        )}
        {expanded && data && data.notes.length > 0 && (
          <ul className="flex flex-col gap-3">
            {data.notes.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-1">
                <time
                  dateTime={entry.created_at}
                  className="text-label-m text-on-surface-variant"
                >
                  {noteDate.format(new Date(entry.created_at))}
                </time>
                <p className="text-body-m break-words text-on-surface">
                  {entry.text}
                </p>
              </li>
            ))}
          </ul>
        )}
        {expanded && data?.hasMore && (
          <Button
            variant="text"
            className="mt-2"
            onClick={() => setLimit((value) => value + DIARY_PAGE_SIZE)}
          >
            Ver mais
          </Button>
        )}
      </div>
    </div>
  );
}
