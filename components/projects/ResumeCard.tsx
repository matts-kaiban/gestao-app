"use client";

import { useState } from "react";
import { toast } from "sonner";
import { EndSessionDialog } from "@/components/session/EndSessionDialog";
import { useOpenTaskDetail } from "@/components/tasks/TaskDetailProvider";
import { Icon } from "@/components/ui/icon";
import {
  useOpenSession,
  useProjectBundle,
  useStartSession,
} from "@/lib/data/hooks";
import type { SessionRow } from "@/lib/data/sessions";
import { APP_TIME_ZONE } from "@/lib/domain/dates";
import { nextTask } from "@/lib/domain/next-task";
import { sessionState } from "@/lib/domain/session";

export const noteDate = new Intl.DateTimeFormat("pt-BR", {
  timeZone: APP_TIME_ZONE,
  dateStyle: "short",
  timeStyle: "short",
});

const sinceTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: APP_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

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
 * Card "Onde você parou" (P4/P5, Figma: gradiente azul→amarelo): a próxima
 * tarefa e a etapa dela, a nota de retomada mais recente e o "Continuar", que
 * abre a sessão de trabalho (P6) e leva até a próxima tarefa. Com a sessão
 * aberta, mostra desde quando e o "Encerrar sessão".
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
  const nextStage = next
    ? data.stages.find((s) => s.id === next.stageId)
    : undefined;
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
    <section
      aria-labelledby="resume-title"
      className="flex flex-col gap-4 rounded-[30px] bg-[linear-gradient(148.68deg,#54bfed_16.667%,#ffd238_83.333%)] p-[26px] text-[#171916]"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="resume-title" className="text-base font-medium">
          Onde você parou
        </h2>
        <Icon name="stars" size={20} className="text-[22px]!" />
      </div>

      <div className="flex min-w-0 flex-col gap-[7px]">
        <p className="text-xs leading-[1.5]">
          {next
            ? `Próxima tarefa${nextStage ? ` · ${nextStage.name}` : ""}`
            : "Próxima tarefa"}
        </p>
        <p
          data-testid="next-task"
          className="font-title text-2xl leading-[1.2] break-words"
        >
          {next ? next.title : "Nenhuma tarefa aberta"}
        </p>
      </div>

      {note && (
        <figure className="flex flex-col gap-0.5 rounded-[18px] bg-white/45 px-3.5 py-2.5">
          <figcaption className="text-xs text-[#171916]/70">
            Nota de {noteDate.format(new Date(note.created_at))}
          </figcaption>
          <blockquote
            data-testid="latest-note"
            className="line-clamp-4 text-sm leading-[1.5] break-words"
          >
            {note.text}
          </blockquote>
        </figure>
      )}

      {inSession && (
        <p
          data-testid="session-chip"
          className="inline-flex h-8 items-center gap-2 self-start rounded-full bg-white/60 px-3 text-xs font-medium text-[#23804d]"
        >
          <Icon name="play_arrow" size={20} className="text-[16px]!" />
          Em sessão desde {sinceTime.format(new Date(inSession.started_at))}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onContinue}
          disabled={start.isPending}
          className="flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[#171916] pr-4 pl-3.5 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-default disabled:opacity-70"
        >
          <Icon name="play_arrow" size={20} className="text-[18px]!" />
          Continuar
        </button>
        {inSession && (
          <button
            type="button"
            onClick={() => setEnding(true)}
            className="flex h-10 cursor-pointer items-center gap-2 rounded-full bg-white/60 pr-4 pl-3.5 text-sm font-medium text-[#171916] transition-colors hover:bg-white/80"
          >
            <Icon name="stop_circle" size={20} className="text-[18px]!" />
            Encerrar sessão
          </button>
        )}
      </div>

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
