"use client";

import { useRouter } from "next/navigation";
import { useToday } from "@/components/tasks/use-today";
import { Icon } from "@/components/ui/icon";
import {
  useCompletedToday,
  useOpenSession,
  usePreferences,
  useSavePreferences,
  useStartSession,
  useTodayData,
  useWorkspaceData,
} from "@/lib/data/hooks";
import { DEFAULT_PREFERENCES } from "@/lib/data/settings";
import { weekRange } from "@/lib/domain/dates";
import { buildToday } from "@/lib/domain/today";
import { cn } from "@/lib/utils";

export function TodayWidgets() {
  const router = useRouter();
  const today = useToday();
  const weekStart = weekRange(today).start;

  const { data: openSession } = useOpenSession();
  const startSession = useStartSession();
  const { data: workspace } = useWorkspaceData(weekStart);
  const { data: todayData } = useTodayData(today);
  const { data: completedToday = [] } = useCompletedToday(today);
  const { data: preferences } = usePreferences();
  const savePreferences = useSavePreferences();

  const projects = workspace?.projects ?? [];
  const stages = workspace?.stages ?? [];
  const weeklyFocus = workspace?.weeklyFocus ?? null;

  const focusedProject =
    (openSession
      ? projects.find((p) => p.id === openSession.project_id)
      : null) ??
    (weeklyFocus
      ? projects.find((p) => p.id === weeklyFocus.projectId)
      : null) ??
    projects[0] ??
    null;

  const focusedStage = focusedProject
    ? (weeklyFocus?.stageId && weeklyFocus.projectId === focusedProject.id
        ? stages.find((s) => s.id === weeklyFocus.stageId)
        : null) ??
      stages.find((s) => s.project_id === focusedProject.id) ??
      null
    : null;

  const handleContinueFocus = () => {
    if (!focusedProject) {
      router.push("/projetos");
      return;
    }
    if (!openSession || openSession.project_id !== focusedProject.id) {
      startSession.mutate(focusedProject.id);
    }
    router.push(`/projetos/${focusedProject.id}`);
  };

  const routines = preferences?.routines ?? DEFAULT_PREFERENCES.routines;

  const toggleRoutine = (id: string) => {
    const nextRoutines = routines.map((r) => {
      if (r.id !== id) return r;
      const dates = r.completedDates ?? [];
      const done = dates.includes(today);
      return {
        ...r,
        completedDates: done
          ? dates.filter((d) => d !== today)
          : [...dates, today],
      };
    });
    savePreferences.mutate({ routines: nextRoutines });
  };

  // Cálculo do card "Seu dia"
  const todayItems = todayData
    ? buildToday({ ...todayData.input, today })
    : [];
  const recurringDoneToday = todayData
    ? todayData.input.completions.filter((c) => c.date === today).length
    : 0;
  const routinesDoneToday = routines.filter((r) =>
    (r.completedDates ?? []).includes(today),
  ).length;
  const routinesRemaining = routines.length - routinesDoneToday;

  const doneCount =
    completedToday.length + recurringDoneToday + routinesDoneToday;
  const openTasksCount = todayItems.filter((i) => i.kind !== "project").length;
  const totalCount = doneCount + openTasksCount + routinesRemaining;

  return (
    <aside className="flex w-full flex-col gap-6 lg:w-[320px] shrink-0">
      {/* 1. Card Foco agora (Gradiente Azul -> Amarelo do Figma) */}
      <div className="relative flex flex-col justify-between overflow-hidden rounded-[30px] bg-gradient-to-br from-[#54bfed] to-[#ffd238] p-[26px] shadow-xs text-[#262626] min-h-[196px]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-tight text-[#262626]">
            Foco agora
          </span>
          <Icon name="light_mode" size={20} className="text-[#262626]" />
        </div>

        <div className="my-3 flex flex-col gap-1">
          <span className="text-xs font-medium text-[#262626]/80">
            {focusedProject ? focusedProject.name : "Sem sessão ativa"}
          </span>
          <h2 className="text-[22px] font-medium tracking-tight text-[#262626] leading-snug">
            {focusedStage
              ? focusedStage.name
              : focusedProject
                ? focusedProject.name
                : "Escolha um projeto"}
          </h2>
          <span className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] text-[#262626]/80">
            <Icon name="schedule" size={20} />
            <span>
              {focusedProject
                ? openSession?.project_id === focusedProject.id
                  ? `Sessão em andamento · ${focusedProject.progress}% feito`
                  : `Pronto para retomar · ${focusedProject.progress}% feito`
                : "Inicie um projeto no Workspace"}
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={handleContinueFocus}
          className="inline-flex items-center gap-1.5 self-start rounded-full bg-[#191c18] px-4.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-black transition-colors cursor-pointer"
        >
          <Icon name="play_arrow" size={20} className="text-white" />
          <span>Continuar</span>
        </button>
      </div>

      {/* 2. Card Seu dia */}
      <div className="flex flex-col gap-3 rounded-[30px] border border-black/5 bg-[#fafbf8] p-[26px] shadow-2xs">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-medium tracking-tight text-[#191c18]">
            Seu dia
          </h2>
          <Icon name="today" size={20} className="text-[#777b74]" />
        </div>

        <div className="flex flex-col gap-1 pt-1">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[52px] font-normal leading-none tracking-tight text-[#191c18]">
              {doneCount}
            </span>
            <span className="text-xl font-normal text-[#777b74]">
              de {totalCount}
            </span>
          </div>
          <span className="text-xs text-[#777b74]">
            tarefas concluídas hoje
          </span>
        </div>

        {/* Barra de blocos coloridos */}
        <div className="mt-1 grid grid-cols-3 gap-1.5 h-6">
          <div className="rounded-[6px] bg-[#a5ed52]" title="Feito" />
          <div className="rounded-[6px] bg-[#54bfed]" title="Fazendo" />
          <div className="rounded-[6px] bg-[#ffd238]" title="A fazer" />
        </div>

        {/* Legenda */}
        <div className="flex items-center justify-center gap-4 pt-1 text-[11px] text-[#777b74]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#a5ed52]" />
            Feito
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#54bfed]" />
            Fazendo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#ffd238]" />
            A fazer
          </span>
        </div>
      </div>

      {/* 3. Card Rotinas */}
      <div className="flex flex-col gap-4 rounded-[30px] border border-black/5 bg-[#fafbf8] p-[26px] shadow-2xs">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-medium tracking-tight text-[#191c18]">
            Rotinas
          </h2>
          <Icon name="repeat" size={20} className="text-[#777b74]" />
        </div>

        {routines.length > 0 ? (
          <div className="flex flex-col gap-3">
            {routines.map((routine) => {
              const done = (routine.completedDates ?? []).includes(today);
              return (
                <div
                  key={routine.id}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleRoutine(routine.id)}
                    className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
                  >
                    {done ? (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e6f4ea] text-[#35815a]">
                        <Icon name="check" size={20} />
                      </span>
                    ) : (
                      <span className="h-5 w-5 shrink-0 rounded-full border border-black/15 bg-white" />
                    )}
                    <span
                      className={cn(
                        "truncate",
                        done
                          ? "line-through text-[#777b74]"
                          : "font-medium text-[#191c18]",
                      )}
                    >
                      {routine.title}
                    </span>
                  </button>
                  <span className="text-[11px] text-[#777b74] lowercase shrink-0">
                    {routine.freq}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#777b74]">
            Nenhuma rotina configurada. Adicione rotinas em Configurações.
          </p>
        )}
      </div>
    </aside>
  );
}
