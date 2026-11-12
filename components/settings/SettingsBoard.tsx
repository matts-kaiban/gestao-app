"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { AiUsage } from "@/components/settings/AiUsage";
import { Categories } from "@/components/settings/Categories";
import { ExportAll } from "@/components/settings/ExportAll";
import { SessionInfo } from "@/components/settings/SessionInfo";
import { StorageUsage } from "@/components/settings/StorageUsage";
import { Icon } from "@/components/ui/icon";
import { usePreferences, useSavePreferences } from "@/lib/data/hooks";
import {
  DEFAULT_PREFERENCES,
  type AppPreferences,
  type RoutineFrequency,
} from "@/lib/data/settings";
import type { IconName } from "@/lib/design/icons";
import { cn } from "@/lib/utils";

const ROADMAP_PERIODS: AppPreferences["roadmapPeriod"][] = [
  "Semanas",
  "Semestre",
  "Trimestre",
  "Ano",
];
const HIDE_UNTIL_OPTIONS: AppPreferences["hideUntil"][] = [
  "Amanhã",
  "Em 2 dias",
  "Na próxima semana",
];
const STALE_DAYS_OPTIONS: AppPreferences["staleInboxDays"][] = [3, 5, 7];
const DEADLINE_BEFORE_OPTIONS: AppPreferences["notifyDeadlinesBefore"][] = [
  "No dia",
  "1 dia antes",
  "3 dias antes",
];
const ROUTINE_FREQS: RoutineFrequency[] = [
  "Diária",
  "Seg a sex",
  "3x na semana",
];

const EFFORT_CYCLES = {
  light: ["Até 30 min", "Até 1 hora", "Até 2 horas"],
  medium: ["2 a 4 horas", "Meio dia", "1 turno"],
  heavy: ["1 dia ou mais", "2+ dias", "1 semana"],
} as const;

function nextInCycle<T>(list: readonly T[], current: T): T {
  const idx = list.indexOf(current);
  return list[(idx + 1) % list.length];
}

function SettingsCard({
  id,
  icon,
  title,
  subtitle,
  children,
}: {
  id: string;
  icon: IconName;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-[30px] border border-black/5 bg-[#fafbf8] p-6 sm:p-[26px] shadow-2xs"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f0f1ed] text-[#191c18]">
          <Icon name={icon} size={20} />
        </span>
        <div className="flex flex-col gap-0.5 pt-0.5">
          <h2
            id={id}
            className="text-[18px] font-medium tracking-tight text-[#191c18]"
          >
            {title}
          </h2>
          {subtitle && <p className="text-xs text-[#777b74]">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer",
        checked ? "bg-[#191c18]" : "bg-[#dcded8]",
      )}
    >
      <span
        className={cn(
          "h-5 w-5 rounded-full bg-white shadow-2xs transition-transform",
          checked ? "translate-x-5" : "translate-x-0",
        )}
      />
    </button>
  );
}

export function SettingsBoard() {
  const { data: prefs = DEFAULT_PREFERENCES } = usePreferences();
  const save = useSavePreferences();

  const [addingRoutine, setAddingRoutine] = useState(false);
  const [newRoutineTitle, setNewRoutineTitle] = useState("");
  const [newRoutineFreq, setNewRoutineFreq] =
    useState<RoutineFrequency>("Diária");

  const updatePref = (patch: Partial<AppPreferences>) => {
    save.mutate(patch);
  };

  const handleAddRoutine = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newRoutineTitle.trim();
    if (!trimmed) return;
    const nextRoutines = [
      ...prefs.routines,
      {
        id: `rt-${Date.now()}`,
        title: trimmed,
        freq: newRoutineFreq,
        completedDates: [],
      },
    ];
    updatePref({ routines: nextRoutines });
    setNewRoutineTitle("");
    setAddingRoutine(false);
    toast("Rotina adicionada");
  };

  const handleCycleRoutineFreq = (id: string) => {
    const nextRoutines = prefs.routines.map((r) =>
      r.id === id ? { ...r, freq: nextInCycle(ROUTINE_FREQS, r.freq) } : r,
    );
    updatePref({ routines: nextRoutines });
  };

  const handleRemoveRoutine = (id: string) => {
    const nextRoutines = prefs.routines.filter((r) => r.id !== id);
    updatePref({ routines: nextRoutines });
  };

  return (
    <div className="flex flex-col gap-6 w-full">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUNA 1: Armazenamento, Exportar e Sessão (3 cols) */}
        <div className="lg:col-span-3 flex flex-col gap-6">
          <SettingsCard id="armazenamento" icon="cloud" title="Armazenamento">
            <StorageUsage />
          </SettingsCard>

          <SettingsCard id="exportar" icon="download" title="Exportar">
            <ExportAll />
          </SettingsCard>

          <SettingsCard id="sessao" icon="logout" title="Sessão">
            <SessionInfo />
          </SettingsCard>
        </div>

        {/* COLUNA 2: Geral, Hoje e Caixa de entrada (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Card Geral */}
          <SettingsCard
            id="geral"
            icon="tune"
            title="Geral"
            subtitle="Como o app abre e como os projetos aparecem."
          >
            <div className="flex flex-col divide-y divide-black/5">
              {/* Tela inicial */}
              <div className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Tela inicial
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Onde o app abre.
                  </span>
                </div>
                <div className="flex items-center rounded-full bg-[#f0f1ed] p-1 gap-0.5">
                  {(["Hoje", "Caixa", "Workspace"] as const).map((opt) => {
                    const active = prefs.homeScreen === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => updatePref({ homeScreen: opt })}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                          active
                            ? "bg-[#191c18] text-white shadow-2xs"
                            : "text-[#191c18] hover:bg-black/5",
                        )}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Visualização dos projetos */}
              <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Visualização dos projetos
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Padrão ao abrir o Workspace.
                  </span>
                </div>
                <div className="flex items-center rounded-full bg-[#f0f1ed] p-1 gap-0.5">
                  {(["Lista", "Kanban", "Roadmap"] as const).map((opt) => {
                    const active = prefs.defaultView === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => updatePref({ defaultView: opt })}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                          active
                            ? "bg-[#191c18] text-white shadow-2xs"
                            : "text-[#191c18] hover:bg-black/5",
                        )}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Período do roadmap */}
              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Período do roadmap
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Quanto tempo a linha do tempo mostra.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updatePref({
                      roadmapPeriod: nextInCycle(
                        ROADMAP_PERIODS,
                        prefs.roadmapPeriod,
                      ),
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-medium text-[#191c18] shadow-2xs hover:bg-[#f0f1ed] transition-colors cursor-pointer"
                >
                  <span>{prefs.roadmapPeriod}</span>
                  <Icon
                    name="expand_more"
                    size={20}
                    className="text-[#777b74]"
                  />
                </button>
              </div>

              {/* A semana começa na */}
              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-xs font-semibold text-[#191c18]">
                  A semana começa na
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updatePref({
                      weekStartsOn:
                        prefs.weekStartsOn === "Segunda-feira"
                          ? "Domingo"
                          : "Segunda-feira",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-medium text-[#191c18] shadow-2xs hover:bg-[#f0f1ed] transition-colors cursor-pointer"
                >
                  <span>{prefs.weekStartsOn}</span>
                  <Icon
                    name="expand_more"
                    size={20}
                    className="text-[#777b74]"
                  />
                </button>
              </div>

              {/* Busca global */}
              <div className="flex items-center justify-between gap-3 py-3 last:pb-0">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Busca global
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Buscar tarefas, projetos e notas.
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <kbd className="flex h-6 min-w-6 items-center justify-center rounded-[6px] border border-black/10 bg-white px-1.5 font-sans text-[11px] font-medium text-[#191c18] shadow-2xs">
                    ⌘
                  </kbd>
                  <kbd className="flex h-6 min-w-6 items-center justify-center rounded-[6px] border border-black/10 bg-white px-1.5 font-sans text-[11px] font-medium text-[#191c18] shadow-2xs">
                    K
                  </kbd>
                </div>
              </div>
            </div>
          </SettingsCard>

          {/* Card Hoje */}
          <SettingsCard
            id="config-hoje"
            icon="today"
            title="Hoje"
            subtitle="O que aparece na sua lista do dia."
          >
            <div className="flex flex-col divide-y divide-black/5">
              {/* Projetos em Avançar nos projetos */}
              <div className="flex items-center justify-between gap-3 py-3 first:pt-0">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Projetos em “Avançar nos projetos”
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Quantos projetos são sugeridos por dia.
                  </span>
                </div>
                <div className="flex items-center gap-2 rounded-full border border-black/10 bg-white px-2.5 py-1 text-xs font-semibold text-[#191c18] shadow-2xs">
                  <button
                    type="button"
                    aria-label="Diminuir quantidade"
                    onClick={() =>
                      updatePref({
                        projectsPerDay: Math.max(1, prefs.projectsPerDay - 1),
                      })
                    }
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] cursor-pointer"
                  >
                    <Icon name="remove" size={20} />
                  </button>
                  <span className="min-w-3 text-center">
                    {prefs.projectsPerDay}
                  </span>
                  <button
                    type="button"
                    aria-label="Aumentar quantidade"
                    onClick={() =>
                      updatePref({
                        projectsPerDay: Math.min(10, prefs.projectsPerDay + 1),
                      })
                    }
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] cursor-pointer"
                  >
                    <Icon name="add" size={20} />
                  </button>
                </div>
              </div>

              {/* Quando escolher Hoje não */}
              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Quando escolher “Hoje não”
                  </span>
                  <span className="truncate text-[11px] text-[#777b74]">
                    O projeto volta a ser sugerido...
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updatePref({
                      hideUntil: nextInCycle(
                        HIDE_UNTIL_OPTIONS,
                        prefs.hideUntil,
                      ),
                    })
                  }
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-medium text-[#191c18] shadow-2xs hover:bg-[#f0f1ed] transition-colors cursor-pointer"
                >
                  <span>{prefs.hideUntil}</span>
                  <Icon
                    name="expand_more"
                    size={20}
                    className="text-[#777b74]"
                  />
                </button>
              </div>

              {/* Lembrete para planejar o dia */}
              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-xs font-semibold text-[#191c18]">
                  Lembrete para planejar o dia
                </span>
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white px-3 py-1 text-xs font-medium text-[#191c18] shadow-2xs">
                    <Icon
                      name="schedule"
                      size={20}
                      className="text-[#777b74]"
                    />
                    <span>{prefs.planDayReminderTime}</span>
                  </span>
                  <Toggle
                    label="Lembrete para planejar o dia"
                    checked={prefs.planDayReminder}
                    onChange={(next) => updatePref({ planDayReminder: next })}
                  />
                </div>
              </div>

              {/* Rotinas */}
              <div className="flex flex-col gap-2.5 pt-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Rotinas
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Tarefas recorrentes que aparecem todo dia em Hoje.
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {prefs.routines.map((rt) => (
                    <div
                      key={rt.id}
                      className="flex items-center justify-between gap-2 rounded-[14px] border border-black/5 bg-white px-3.5 py-2 text-xs shadow-2xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon
                          name="repeat"
                          size={20}
                          className="text-[#777b74] shrink-0"
                        />
                        <span className="truncate font-medium text-[#191c18]">
                          {rt.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCycleRoutineFreq(rt.id)}
                          aria-label={`Frequência de ${rt.title}: ${rt.freq}`}
                          className="inline-flex items-center gap-1 rounded-full bg-[#f0f1ed] px-2.5 py-1 text-[11px] font-medium text-[#191c18] hover:bg-[#e4e6e0] transition-colors cursor-pointer"
                        >
                          <span>{rt.freq}</span>
                          <Icon
                            name="expand_more"
                            size={20}
                            className="text-[#777b74]"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRoutine(rt.id)}
                          aria-label={`Remover rotina ${rt.title}`}
                          className="flex h-6 w-6 items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed] cursor-pointer"
                        >
                          <Icon name="close" size={20} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {addingRoutine ? (
                  <form
                    onSubmit={handleAddRoutine}
                    className="mt-1 flex flex-wrap items-center gap-2 rounded-[14px] border border-black/10 bg-white p-2"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={newRoutineTitle}
                      onChange={(e) => setNewRoutineTitle(e.target.value)}
                      placeholder="Nome da rotina (ex.: Ler 20 min)"
                      className="h-8 flex-1 min-w-[140px] px-2 text-xs text-[#191c18] placeholder:text-[#777b74] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setNewRoutineFreq((f) => nextInCycle(ROUTINE_FREQS, f))
                      }
                      className="rounded-full bg-[#f0f1ed] px-2.5 py-1 text-[11px] font-medium text-[#191c18] cursor-pointer"
                    >
                      {newRoutineFreq}
                    </button>
                    <button
                      type="submit"
                      className="rounded-full bg-[#191c18] px-3 py-1 text-xs font-medium text-white cursor-pointer"
                    >
                      Adicionar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingRoutine(false);
                        setNewRoutineTitle("");
                      }}
                      className="rounded-full px-2 py-1 text-xs text-[#777b74] hover:text-[#191c18] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAddingRoutine(true)}
                    className="mt-1 inline-flex items-center gap-1.5 self-start rounded-full bg-[#f0f1ed] px-3.5 py-2 text-xs font-medium text-[#191c18] hover:bg-[#e4e6e0] transition-colors cursor-pointer"
                  >
                    <Icon name="add" size={20} />
                    <span>Nova rotina</span>
                  </button>
                )}
              </div>
            </div>
          </SettingsCard>

          {/* Card Caixa de entrada */}
          <SettingsCard
            id="config-caixa"
            icon="inbox"
            title="Caixa de entrada"
            subtitle="Captura e organização das ideias soltas."
          >
            <div className="flex flex-col divide-y divide-black/5">
              <div className="flex items-center justify-between gap-3 py-3 first:pt-0">
                <span className="text-xs font-semibold text-[#191c18]">
                  Avisar quando um item ficar parado há
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updatePref({
                      staleInboxDays: nextInCycle(
                        STALE_DAYS_OPTIONS,
                        prefs.staleInboxDays,
                      ),
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-medium text-[#191c18] shadow-2xs hover:bg-[#f0f1ed] transition-colors cursor-pointer"
                >
                  <span>{prefs.staleInboxDays} dias</span>
                  <Icon
                    name="expand_more"
                    size={20}
                    className="text-[#777b74]"
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Sugestões da IA nos itens
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Mostra dicas como “Parece um projeto”.
                  </span>
                </div>
                <Toggle
                  label="Sugestões da IA nos itens"
                  checked={prefs.inboxAiTips}
                  onChange={(next) => updatePref({ inboxAiTips: next })}
                />
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Salvar a captura com Enter
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Shift + Enter quebra a linha.
                  </span>
                </div>
                <Toggle
                  label="Salvar a captura com Enter"
                  checked={prefs.saveWithEnter}
                  onChange={(next) => updatePref({ saveWithEnter: next })}
                />
              </div>

              <div className="flex items-center justify-between gap-3 py-3 last:pb-0">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Atalho de captura rápida
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Abre o campo de captura de qualquer tela.
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <kbd className="flex h-6 min-w-6 items-center justify-center rounded-[6px] border border-black/10 bg-white px-1.5 font-sans text-[11px] font-medium text-[#191c18] shadow-2xs">
                    ⌘
                  </kbd>
                  <kbd className="flex h-6 min-w-6 items-center justify-center rounded-[6px] border border-black/10 bg-white px-1.5 font-sans text-[11px] font-medium text-[#191c18] shadow-2xs">
                    ⇧
                  </kbd>
                  <kbd className="flex h-6 min-w-6 items-center justify-center rounded-[6px] border border-black/10 bg-white px-1.5 font-sans text-[11px] font-medium text-[#191c18] shadow-2xs">
                    N
                  </kbd>
                </div>
              </div>
            </div>
          </SettingsCard>
        </div>

        {/* COLUNA 3: IA, Status e esforço, Notificações (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          {/* Card IA */}
          <SettingsCard
            id="ia"
            icon="auto_awesome"
            title="IA"
            subtitle="Como a IA processa as ideias da caixa de entrada."
          >
            <AiUsage />
          </SettingsCard>

          {/* Card Status e esforço */}
          <SettingsCard
            id="status-esforco"
            icon="label"
            title="Status e esforço"
            subtitle="Nomes e cores usados no Kanban, na Lista e no Roadmap."
          >
            <div className="flex flex-col divide-y divide-black/5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <span className="text-xs font-semibold text-[#191c18]">
                  Status das tarefas
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-black/5 bg-white px-2.5 py-1 text-[11px] font-medium text-[#191c18] shadow-2xs">
                    <span className="h-2 w-2 rounded-full bg-[#ffd238]" />
                    <span>{prefs.statusLabels.todo}</span>
                    <Icon name="edit" size={20} className="text-[#777b74]" />
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-black/5 bg-white px-2.5 py-1 text-[11px] font-medium text-[#191c18] shadow-2xs">
                    <span className="h-2 w-2 rounded-full bg-[#54bfed]" />
                    <span>{prefs.statusLabels.doing}</span>
                    <Icon name="edit" size={20} className="text-[#777b74]" />
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-black/5 bg-white px-2.5 py-1 text-[11px] font-medium text-[#191c18] shadow-2xs">
                    <span className="h-2 w-2 rounded-full bg-[#a5ed52]" />
                    <span>{prefs.statusLabels.done}</span>
                    <Icon name="edit" size={20} className="text-[#777b74]" />
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Níveis de esforço
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Quanto tempo cada nível representa. A IA usa isso para
                    estimar as etapas.
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {(
                    [
                      {
                        key: "light",
                        badge: "Leve",
                        tone: "bg-[#e6f4ea] text-[#35815a]",
                        time: prefs.effortLabels.light,
                        cycle: EFFORT_CYCLES.light,
                      },
                      {
                        key: "medium",
                        badge: "Média",
                        tone: "bg-[#fef0c7] text-[#8a5a00]",
                        time: prefs.effortLabels.medium,
                        cycle: EFFORT_CYCLES.medium,
                      },
                      {
                        key: "heavy",
                        badge: "Pesada",
                        tone: "bg-[#fadcd9] text-[#9e2a2b]",
                        time: prefs.effortLabels.heavy,
                        cycle: EFFORT_CYCLES.heavy,
                      },
                    ] as const
                  ).map((lvl) => (
                    <div
                      key={lvl.badge}
                      className="flex items-center justify-between rounded-[14px] border border-black/5 bg-white px-3.5 py-2 text-xs shadow-2xs"
                    >
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                          lvl.tone,
                        )}
                      >
                        {lvl.badge}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updatePref({
                            effortLabels: {
                              ...prefs.effortLabels,
                              [lvl.key]: nextInCycle(lvl.cycle, lvl.time),
                            },
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-[#f0f1ed] px-2.5 py-1 text-[11px] font-medium text-[#191c18] hover:bg-[#e4e6e0] transition-colors cursor-pointer"
                      >
                        <span>{lvl.time}</span>
                        <Icon
                          name="expand_more"
                          size={20}
                          className="text-[#777b74]"
                        />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </SettingsCard>

          {/* Card Notificações */}
          <SettingsCard
            id="notificacoes"
            icon="notifications"
            title="Notificações"
            subtitle="Avisos no sino do topo da tela."
          >
            <div className="flex flex-col divide-y divide-black/5">
              <div className="flex items-center justify-between gap-3 py-3 first:pt-0">
                <span className="text-xs font-semibold text-[#191c18]">
                  Prazos das entregas
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updatePref({
                        notifyDeadlinesBefore: nextInCycle(
                          DEADLINE_BEFORE_OPTIONS,
                          prefs.notifyDeadlinesBefore,
                        ),
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white px-3 py-1 text-xs font-medium text-[#191c18] shadow-2xs hover:bg-[#f0f1ed] transition-colors cursor-pointer"
                  >
                    <span>{prefs.notifyDeadlinesBefore}</span>
                    <Icon
                      name="expand_more"
                      size={20}
                      className="text-[#777b74]"
                    />
                  </button>
                  <Toggle
                    label="Prazos das entregas"
                    checked={prefs.notifyDeadlines}
                    onChange={(next) => updatePref({ notifyDeadlines: next })}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Marcos do roadmap
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Ex.: Lançamento do Site pessoal.
                  </span>
                </div>
                <Toggle
                  label="Marcos do roadmap"
                  checked={prefs.notifyMilestones}
                  onChange={(next) => updatePref({ notifyMilestones: next })}
                />
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Itens parados na caixa de entrada
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    Segue o prazo definido em Caixa de entrada.
                  </span>
                </div>
                <Toggle
                  label="Itens parados na caixa de entrada"
                  checked={prefs.notifyStaleInbox}
                  onChange={(next) => updatePref({ notifyStaleInbox: next })}
                />
              </div>

              <div className="flex items-center justify-between gap-3 py-3 last:pb-0">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-[#191c18]">
                    Resumo do fim do dia
                  </span>
                  <span className="text-[11px] text-[#777b74]">
                    O que foi concluído e o que fica para amanhã.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white px-2.5 py-1 text-xs font-medium text-[#191c18] shadow-2xs">
                    <Icon
                      name="schedule"
                      size={20}
                      className="text-[#777b74]"
                    />
                    <span>{prefs.notifyEndDaySummaryTime}</span>
                  </span>
                  <Toggle
                    label="Resumo do fim do dia"
                    checked={prefs.notifyEndDaySummary}
                    onChange={(next) =>
                      updatePref({ notifyEndDaySummary: next })
                    }
                  />
                </div>
              </div>
            </div>
          </SettingsCard>
        </div>
      </div>

      {/* Seção Categorias (preservada para gerenciamento de categorias de projetos) */}
      <SettingsCard
        id="categorias"
        icon="folder"
        title="Categorias"
        subtitle="Etiquetas de cores para agrupar seus projetos no Workspace."
      >
        <Categories />
      </SettingsCard>
    </div>
  );
}
