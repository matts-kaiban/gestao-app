"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { useProjectBundle } from "@/lib/data/hooks";
import { APP_TIME_ZONE } from "@/lib/domain/dates";
import { nextTask } from "@/lib/domain/next-task";

const noteDate = new Intl.DateTimeFormat("pt-BR", {
  timeZone: APP_TIME_ZONE,
  dateStyle: "short",
  timeStyle: "short",
});

/**
 * Bloco "Onde você parou" (P4): a nota de retomada mais recente, a data dela e
 * a próxima tarefa (P5). O Continuar ainda não faz nada: a Tarefa 13 liga a
 * sessão de trabalho aqui.
 */
export function ResumeCard({ projectId }: { projectId: string }) {
  const { data } = useProjectBundle(projectId);
  if (!data) return null;

  const note = data.latestNote;
  const next = nextTask(data.stages, data.tasks);

  return (
    <section aria-labelledby="resume-title">
      <Card className="bg-primary-container px-4 text-on-primary-container sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="resume-title" className="text-title-s">
            Onde você parou
          </h2>
          <p className="text-body-l break-words">
            {note ? note.text : "Nenhuma nota ainda"}
          </p>
          <p className="text-body-s">
            {note && (
              <>Nota de {noteDate.format(new Date(note.created_at))} · </>
            )}
            {next ? (
              <>Próxima tarefa: “{next.title}”</>
            ) : (
              "Nenhuma tarefa aberta"
            )}
          </p>
        </div>
        <Button className="self-start sm:self-center">
          <Icon name="play_arrow" size={20} />
          Continuar
        </Button>
      </Card>
    </section>
  );
}
