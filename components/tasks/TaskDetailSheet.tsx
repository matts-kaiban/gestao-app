"use client";

import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { Chip } from "@/components/m3/chip";
import { SegmentedButton } from "@/components/m3/segmented-button";
import { Switch } from "@/components/m3/switch";
import { WEIGHT_LABELS } from "@/components/projects/TaskRow";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogClose,
  DialogSideSheetContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import {
  useProjectBundle,
  useProjects,
  useTaskDetail,
  useTaskDetailMutation,
  useTaskMutation,
} from "@/lib/data/hooks";
import type { TaskDetail, TaskPatch } from "@/lib/data/tasks";
import { cn } from "@/lib/utils";
import { KANBAN_COLUMNS } from "@/lib/domain/kanban";
import {
  formToRecurrence,
  recurrenceToForm,
  toggleWeekday,
  WEEKDAY_OPTIONS,
  type RecurrenceForm,
  type RecurrenceKind,
} from "@/lib/domain/recurrence-form";
import type { Recurrence, TaskStatus, Weight } from "@/lib/domain/types";
import { Attachments } from "./Attachments";
import { DescriptionEditor } from "./DescriptionEditor";
import { TagPicker } from "./TagPicker";

const TITLE = "Detalhe da tarefa";

/** Abaixo de 600px (janela compacta do M3) o detalhe é uma folha inferior. */
const WIDE_QUERY = "(min-width: 600px)";

function useWideScreen(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false,
  );
}

type TaskDetailSheetProps = {
  /** Tarefa aberta; null fecha o painel. */
  taskId: string | null;
  onClose: () => void;
};

/**
 * Detalhe da tarefa (P8–P10): todos os campos editáveis num painel. No celular
 * é a folha inferior (Drawer); em telas maiores, uma folha lateral à direita.
 * Cada campo salva sozinho; não há botão "Salvar".
 */
export function TaskDetailSheet({ taskId, onClose }: TaskDetailSheetProps) {
  const wide = useWideScreen();
  // Mantém o conteúdo durante a animação de saída.
  const [shownId, setShownId] = useState(taskId);
  if (taskId !== null && taskId !== shownId) setShownId(taskId);

  const open = taskId !== null;
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };
  const body = shownId ? (
    <TaskDetailBody key={shownId} taskId={shownId} onClose={onClose} />
  ) : null;
  const closeButton = (
    <Button variant="text" size="icon" className="text-on-surface-variant" />
  );

  if (wide) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogSideSheetContent className="bg-[#fafbf8] border-l border-black/5">
          <div className="flex shrink-0 items-center gap-2 py-4 pr-3 pl-6 border-b border-black/5">
            <DialogTitle className="flex-1 text-lg font-semibold text-[#191c18]">
              {TITLE}
            </DialogTitle>
            <DialogClose render={closeButton}>
              <Icon name="close" label="Fechar" />
            </DialogClose>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-6 py-5">
            {body}
          </div>
        </DialogSideSheetContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="bg-[#fafbf8]">
        <DrawerHeader className="flex-row items-center gap-2 border-b border-black/5">
          <DrawerTitle className="flex-1 text-lg font-semibold text-[#191c18]">
            {TITLE}
          </DrawerTitle>
          <DrawerClose render={closeButton}>
            <Icon name="close" label="Fechar" />
          </DrawerClose>
        </DrawerHeader>
        {body}
      </DrawerContent>
    </Drawer>
  );
}

function TaskDetailBody({
  taskId,
  onClose,
}: {
  taskId: string;
  onClose: () => void;
}) {
  const { data, isPending, isError, refetch } = useTaskDetail(taskId);
  if (isPending) {
    return (
      <p role="status" className="text-body-l text-on-surface-variant">
        Carregando tarefa…
      </p>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body-l text-on-surface">
          Não foi possível abrir esta tarefa.
        </p>
        <Button variant="tonal" onClick={() => refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  return <TaskDetailForm detail={data} onClose={onClose} />;
}

function Section({
  title,
  children,
  headingId,
}: {
  title: string;
  children: ReactNode;
  headingId?: string;
}) {
  const fallbackId = useId();
  const id = headingId ?? fallbackId;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3
        id={id}
        className="text-xs font-semibold tracking-tight text-[#777b74]"
      >
        {title}
      </h3>
      {children}
    </section>
  );
}

const WEIGHT_OPTIONS = ([1, 2, 3] as const).map((w) => ({
  value: String(w) as `${Weight}`,
  label: WEIGHT_LABELS[w],
}));

const STATUS_OPTIONS = KANBAN_COLUMNS.map(({ status, label }) => ({
  value: status,
  label,
}));

const RECURRENCE_KINDS: { kind: RecurrenceKind; label: string }[] = [
  { kind: "none", label: "Não repete" },
  { kind: "daily", label: "Todo dia" },
  { kind: "weekdays", label: "Dias da semana" },
  { kind: "timesPerWeek", label: "Vezes por semana" },
];

const sameRecurrence = (a: Recurrence | null, b: Recurrence | null) =>
  JSON.stringify(a) === JSON.stringify(b);

const formatDueDate = (date: string) =>
  format(parseISO(date), "EEE, d 'de' MMM 'de' yyyy", { locale: ptBR });

function TaskDetailForm({
  detail,
  onClose,
}: {
  detail: TaskDetail;
  onClose: () => void;
}) {
  const mutation = useTaskDetailMutation(detail.id);
  const taskMutation = useTaskMutation();
  const { data: projects = [] } = useProjects({ status: ["active", "paused"] });
  const { data: projectBundle } = useProjectBundle(detail.projectId ?? "");
  const projectStages = detail.projectId
    ? [...(projectBundle?.stages ?? [])].sort((a, b) => a.position - b.position)
    : [];
  const descriptionId = useId();
  const [title, setTitle] = useState(detail.title);
  const [waitingWho, setWaitingWho] = useState(detail.waitingOn ?? "");
  const [pickingDate, setPickingDate] = useState(false);
  const [recurrence, setRecurrence] = useState<RecurrenceForm>(() =>
    recurrenceToForm(detail.recurrence),
  );
  const recurrenceCheck = formToRecurrence(recurrence);

  const save = (patch: TaskPatch, error = "Não foi possível salvar a tarefa.") =>
    mutation.mutate(patch, { onError: () => toast.error(error) });

  // Último valor enviado de cada campo de texto: sair do campo e fechar o
  // painel podem tentar salvar o mesmo texto, e só o primeiro grava.
  const savedTitle = useRef(detail.title);
  const savedWho = useRef(detail.waitingOn);

  const commitTitle = () => {
    const text = title.trim();
    if (!text) {
      setTitle(savedTitle.current);
      return;
    }
    if (text === savedTitle.current) return;
    savedTitle.current = text;
    save({ title: text }, "Não foi possível renomear a tarefa.");
  };

  const waiting = detail.waitingOn !== null;
  const commitWaitingWho = () => {
    const text = waitingWho.trim();
    if (!waiting || text === savedWho.current) return;
    savedWho.current = text;
    save({ waitingOn: text });
  };
  const toggleWaiting = (on: boolean) => {
    savedWho.current = on ? waitingWho.trim() : null;
    save({ waitingOn: savedWho.current });
  };

  // Fechar o painel (Esc, scrim, arrastar) sem sair do campo: salva o que
  // ficou digitado no título e em "Quem?" ao desmontar.
  const commitPending = useRef(() => {});
  useEffect(() => {
    commitPending.current = () => {
      commitTitle();
      commitWaitingWho();
    };
  });
  useEffect(() => {
    const pending = commitPending;
    return () => pending.current();
  }, []);

  const changeRecurrence = (next: RecurrenceForm) => {
    setRecurrence(next);
    const result = formToRecurrence(next);
    if (result.ok && !sameRecurrence(result.recurrence, detail.recurrence))
      save(
        { recurrence: result.recurrence },
        "Não foi possível salvar a recorrência.",
      );
  };

  return (
    <>
      <label className="flex flex-col gap-2 text-body-m text-on-surface-variant">
        Título
        <Input
          value={title}
          maxLength={500}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
        />
      </label>

      <Section title="Peso">
        <SegmentedButton
          aria-label="Peso"
          options={WEIGHT_OPTIONS}
          value={String(detail.weight) as `${Weight}`}
          onChange={(value) =>
            save({ weight: Number(value) as Weight }, "Não foi possível mudar o peso.")
          }
        />
      </Section>

      <Section title="Status">
        <SegmentedButton<TaskStatus>
          aria-label="Status"
          options={STATUS_OPTIONS}
          value={detail.status}
          onChange={(status) =>
            save({ status }, "Não foi possível mudar o status.")
          }
        />
      </Section>

      <Section title="Projeto e entrega">
        <div className="flex flex-col gap-2.5 rounded-[18px] bg-[#f0f1ed] p-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium text-[#777b74]">
              Mover para projeto
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (detail.projectId !== null) {
                    save(
                      { projectId: null, stageId: null },
                      "Não foi possível mover a tarefa.",
                    );
                  }
                }}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                  detail.projectId === null
                    ? "bg-[#191c18] text-white shadow-2xs"
                    : "bg-white text-[#191c18] hover:bg-black/5",
                )}
              >
                Sem projeto (avulsa)
              </button>
              {projects.map((p) => {
                const active = detail.projectId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (!active) {
                        save(
                          { projectId: p.id, stageId: null },
                          "Não foi possível mover a tarefa.",
                        );
                      }
                    }}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-[#191c18] text-white shadow-2xs"
                        : "bg-white text-[#191c18] hover:bg-black/5",
                    )}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>

          {detail.projectId && projectStages.length > 0 && (
            <div className="flex flex-col gap-1.5 pt-1 border-t border-black/5">
              <span className="text-[11px] font-medium text-[#777b74]">
                Entrega / Etapa
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (detail.stageId !== null) {
                      save(
                        { stageId: null },
                        "Não foi possível mover a tarefa.",
                      );
                    }
                  }}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                    detail.stageId === null
                      ? "bg-[#191c18] text-white shadow-2xs"
                      : "bg-white text-[#191c18] hover:bg-black/5",
                  )}
                >
                  Sem etapa
                </button>
                {projectStages.map((st) => {
                  const active = detail.stageId === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        if (!active) {
                          save(
                            { stageId: st.id },
                            "Não foi possível mover a tarefa.",
                          );
                        }
                      }}
                      className={cn(
                        "rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                        active
                          ? "bg-[#191c18] text-white shadow-2xs"
                          : "bg-white text-[#191c18] hover:bg-black/5",
                      )}
                    >
                      {st.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </Section>

      <Section title="Data">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outlined"
            aria-expanded={pickingDate}
            onClick={() => setPickingDate((v) => !v)}
          >
            <Icon name="calendar_month" size={20} />
            {detail.dueDate ? formatDueDate(detail.dueDate) : "Sem data"}
          </Button>
          {detail.dueDate && (
            <Button
              variant="text"
              onClick={() => {
                setPickingDate(false);
                save({ dueDate: null }, "Não foi possível tirar a data.");
              }}
            >
              Tirar data
            </Button>
          )}
        </div>
        {pickingDate && (
          <Calendar
            mode="single"
            selected={detail.dueDate ? parseISO(detail.dueDate) : undefined}
            defaultMonth={detail.dueDate ? parseISO(detail.dueDate) : undefined}
            onSelect={(date) => {
              setPickingDate(false);
              save(
                { dueDate: date ? format(date, "yyyy-MM-dd") : null },
                "Não foi possível salvar a data.",
              );
            }}
          />
        )}
      </Section>

      <Section title="Aguardando alguém">
        <div className="flex items-center justify-between gap-4">
          <span className="text-body-l text-on-surface">
            Depende de outra pessoa
          </span>
          <Switch
            aria-label="Aguardando alguém"
            checked={waiting}
            onCheckedChange={toggleWaiting}
          />
        </div>
        {waiting && (
          <Input
            aria-label="Quem? (opcional)"
            placeholder="Quem? (opcional)"
            maxLength={200}
            value={waitingWho}
            onChange={(e) => setWaitingWho(e.target.value)}
            onBlur={commitWaitingWho}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
          />
        )}
      </Section>

      <Section title="Recorrência">
        <div
          role="group"
          aria-label="Repetição"
          className="flex flex-wrap gap-2"
        >
          {RECURRENCE_KINDS.map(({ kind, label }) => (
            <Chip
              key={kind}
              variant="filter"
              selected={recurrence.kind === kind}
              onClick={() => changeRecurrence({ ...recurrence, kind })}
            >
              {label}
            </Chip>
          ))}
        </div>
        {recurrence.kind === "weekdays" && (
          <div
            role="group"
            aria-label="Dias da semana"
            className="flex flex-wrap gap-2"
          >
            {WEEKDAY_OPTIONS.map(({ day, short, label }) => (
              <Chip
                key={day}
                variant="filter"
                aria-label={label}
                selected={recurrence.days.includes(day)}
                onClick={() =>
                  changeRecurrence({
                    ...recurrence,
                    days: toggleWeekday(recurrence.days, day),
                  })
                }
              >
                {short}
              </Chip>
            ))}
          </div>
        )}
        {recurrence.kind === "timesPerWeek" && (
          <div
            role="group"
            aria-label="Vezes por semana"
            className="flex flex-wrap gap-2"
          >
            {[1, 2, 3, 4, 5, 6, 7].map((times) => (
              <Chip
                key={times}
                variant="filter"
                aria-label={`${times} ${times === 1 ? "vez" : "vezes"} por semana`}
                selected={recurrence.times === times}
                onClick={() => changeRecurrence({ ...recurrence, times })}
              >
                {`${times}x`}
              </Chip>
            ))}
          </div>
        )}
        {!recurrenceCheck.ok ? (
          // Ainda não salvou: a regra anterior continua valendo até escolher.
          <p role="status" className="text-body-s text-on-surface-variant">
            {recurrenceCheck.error}
          </p>
        ) : (
          recurrence.kind !== "none" && (
            <p className="text-body-s text-on-surface-variant">
              Tarefas que se repetem aparecem em Hoje e não contam no progresso
              do projeto.
            </p>
          )
        )}
      </Section>

      <Section title="Descrição" headingId={descriptionId}>
        <DescriptionEditor
          labelId={descriptionId}
          initialContent={detail.descriptionJson}
          onSave={({ json, text }) =>
            mutation.mutateAsync({
              descriptionJson: json,
              descriptionText: text,
            })
          }
        />
      </Section>

      <Section title="Etiquetas">
        <TagPicker taskId={detail.id} selectedIds={detail.tagIds} />
      </Section>

      <Section title="Anexos">
        <Attachments taskId={detail.id} />
      </Section>

      <div className="pt-2 border-t border-black/5 flex justify-end">
        <Button
          type="button"
          variant="text"
          className="text-error"
          disabled={taskMutation.isPending}
          onClick={() => {
            taskMutation
              .mutateAsync({ type: "delete", id: detail.id })
              .then(
                () => {
                  toast("Tarefa apagada.");
                  onClose();
                },
                () => toast.error("Não foi possível apagar a tarefa."),
              );
          }}
        >
          <Icon name="delete" size={20} />
          Apagar tarefa
        </Button>
      </div>
    </>
  );
}
