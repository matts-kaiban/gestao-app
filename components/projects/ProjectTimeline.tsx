"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useBoardTasks, useCategories, useProjects } from "@/lib/data/hooks";

export type TimelineProject = {
  id: string;
  name: string;
  progress: number;
  status: string;
  created_at: string;
  deadline: string | null;
  category_id: string | null;
  href?: string;
};

export type TimelineCategory = { id: string; name: string };
type ItemStatus = "done" | "doing" | "todo" | "milestone";
type ChecklistItem = { label: string; done: boolean };
export type TimelineItem = {
  id: string;
  projectId: string;
  title: string;
  eyebrow: string;
  start: string;
  end: string;
  status: ItemStatus;
  progress?: number;
  checklist?: ChecklistItem[];
  selected?: boolean;
};

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const LABEL_WIDTH = 140;
const WEEK = 7 * 24 * 60 * 60 * 1000;

function monthDate(year: number, month: number) {
  return new Date(year, month, 1);
}

function monthRangeLabel(start: Date, end: Date) {
  return `${MONTHS[start.getMonth()]} – ${MONTHS[end.getMonth()]} ${end.getFullYear()}`;
}

function dayPosition(value: string, start: Date, end: Date) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Math.max(0, Math.min(1, (date.getTime() - start.getTime()) / (end.getTime() - start.getTime())));
}

function itemStyle(item: TimelineItem, start: Date, end: Date) {
  const itemStart = new Date(`${item.start.slice(0, 10)}T12:00:00`);
  const itemEnd = new Date(`${item.end.slice(0, 10)}T12:00:00`);
  const left = dayPosition(item.start, start, end);
  const right = dayPosition(item.end, start, end);
  const width = Math.max(0.105, right - left);
  const cardLeft = itemStart < start ? 0 : left;
  const cardWidth = itemEnd > end ? 1 - cardLeft : Math.min(width, 1 - cardLeft);
  return { left: `${cardLeft * 100}%`, width: `${cardWidth * 100}%` };
}

function TimelineCard({ item, start, end, onSelect }: { item: TimelineItem; start: Date; end: Date; onSelect: () => void }) {
  const style = itemStyle(item, start, end);
  if (item.status === "milestone") {
    return (
      <button type="button" onClick={onSelect} className="absolute top-1/2 z-[3] flex h-9 -translate-y-1/2 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-[#191c18] px-4 text-xs font-medium text-white shadow-sm" style={{ left: style.left }}>
        <Icon name="flag" size={20} />{item.title}
      </button>
    );
  }
  const colors = item.status === "done"
    ? "bg-[#a5ed52]"
    : item.status === "doing"
      ? "bg-[#56c4eb]"
      : "bg-[#ffcf35]";
  return (
    <button
      type="button"
      onClick={onSelect}
      title={`${item.title} · ${item.eyebrow}`}
      className={`absolute top-1/2 z-[3] flex h-[60px] min-w-0 -translate-y-1/2 items-center gap-2 overflow-hidden rounded-2xl px-4 text-left text-[#171916] transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${colors} ${item.status === "doing" ? "bg-[repeating-linear-gradient(130deg,#56c4eb_0px,#56c4eb_11px,#78d0ef_11px,#78d0ef_17px)]" : ""}`}
      style={style}
    >
      <span className="min-w-0 flex-1 overflow-hidden">
        <span className="block truncate text-[9px] leading-3 text-[#171916]/70">{item.eyebrow}</span>
        <span className="block truncate text-[14px] font-medium leading-[18px]">{item.title}</span>
      </span>
      {item.status === "done" && <span className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-white/80 text-[#538626]"><Icon name="check" size={20} /></span>}
    </button>
  );
}

function SelectedDelivery({ item, project, close, href }: { item: TimelineItem; project: TimelineProject; close: () => void; href: string }) {
  const checks = item.checklist ?? [
    { label: "Etapas concluídas", done: true },
    { label: "Revisar detalhes", done: true },
    { label: "Finalizar entrega", done: false },
  ];
  const progress = item.progress ?? (item.status === "done" ? 100 : item.status === "todo" ? 0 : 60);
  return (
    <aside aria-label={`Detalhes de ${item.title}`} className="absolute left-[calc(140px+39%)] top-[92px] z-20 w-[284px] max-w-[calc(100%-150px)] rounded-[20px] bg-white p-4 shadow-[0_12px_32px_rgba(23,25,22,0.16)] sm:left-[calc(140px+39%)]">
      <span aria-hidden="true" className="absolute -top-2 left-1/2 size-4 rotate-45 bg-white" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[16px] font-medium text-[#171916]">{item.title}</h3>
          <p className="mt-0.5 truncate text-xs text-[#777b74]">{project.name} · {item.eyebrow}</p>
        </div>
        <button type="button" onClick={close} aria-label="Fechar detalhes" className="-mr-2 -mt-2 flex size-8 shrink-0 items-center justify-center rounded-full text-[#777b74] hover:bg-[#f0f1ed]"><Icon name="close" size={20} /></button>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <span className="rounded-full bg-[#f0f1ed] px-2.5 py-1 text-[11px] font-medium text-[#171916]">{item.status === "done" ? "Feito" : item.status === "doing" ? "Fazendo" : "A fazer"}</span>
        {item.status === "doing" && <span className="rounded-full border border-[#b9e5cd] bg-[#edf8f1] px-2.5 py-1 text-[11px] text-[#26734a]">◉ Leve</span>}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-[#777b74]">
        <span className="flex min-w-0 items-center gap-1 truncate"><Icon name="calendar_month" size={20} />{new Date(`${item.start}T12:00:00`).getDate()} {MONTHS[new Date(`${item.start}T12:00:00`).getMonth()]} – {new Date(`${item.end}T12:00:00`).getDate()} {MONTHS[new Date(`${item.end}T12:00:00`).getMonth()]}</span>
        <strong className="text-[#171916]">{progress}%</strong>
      </div>
      <div className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full"><span className="bg-[#a5ed52]" style={{ width: `${Math.min(progress, 40)}%` }} /><span className="bg-[#56c4eb]" style={{ width: `${Math.max(0, Math.min(progress - 40, 40))}%` }} /><span className="bg-[#ffcf35]" style={{ width: `${Math.max(0, 100 - progress)}%` }} /></div>
      <ul className="mt-3 flex flex-col gap-1.5">
        {checks.slice(0, 3).map((check) => <li key={check.label} className="flex h-9 items-center gap-2.5 rounded-xl bg-[#f0f1ed] px-3 text-xs text-[#777b74]"><span className={`flex size-[18px] shrink-0 items-center justify-center rounded-full ${check.done ? "bg-[#e0f2e8] text-[#258454]" : "border border-[#dfe2dc] bg-white"}`}>{check.done && <Icon name="check" size={20} />}</span><span className={check.done ? "line-through decoration-transparent" : "font-medium text-[#171916]"}>{check.label}</span></li>)}
      </ul>
      <Link href={href} className="mt-3 flex h-[38px] items-center justify-center gap-2 rounded-full bg-[#191c18] text-xs font-medium text-white hover:bg-[#30342f]"><Icon name="play_arrow" size={20} />Continuar entrega</Link>
    </aside>
  );
}

export function ProjectTimeline({
  previewProjects,
  previewCategories,
  previewItems,
  previewToday,
}: {
  previewProjects?: TimelineProject[];
  previewCategories?: TimelineCategory[];
  previewItems?: TimelineItem[];
  previewToday?: string;
} = {}) {
  const now = previewToday ? new Date(`${previewToday}T12:00:00`) : new Date();
  const [period, setPeriod] = useState(() => Math.floor(now.getMonth() / 6) * 6);
  const [periodYear, setPeriodYear] = useState(now.getFullYear());
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(() => previewItems?.find((item) => item.selected)?.id ?? null);
  const enabled = !previewProjects;
  const { data: queriedProjects = [], isPending, isError, refetch } = useProjects({ enabled });
  const { data: queriedCategories = [] } = useCategories({ enabled: !previewCategories });
  const { data: boardTasks = [] } = useBoardTasks(undefined, { enabled });
  const projects: TimelineProject[] = (previewProjects ?? queriedProjects).map((project) => ({
    id: project.id,
    name: project.name,
    progress: project.progress,
    status: project.status,
    created_at: project.created_at,
    deadline: project.deadline,
    category_id: project.category_id,
    href: "href" in project ? project.href : undefined,
  }));
  const categories = previewCategories ?? queriedCategories;
  const start = useMemo(() => monthDate(periodYear, period), [period, periodYear]);
  const end = useMemo(() => monthDate(periodYear, period + 6), [period, periodYear]);
  const months = Array.from({ length: 6 }, (_, index) => monthDate(periodYear, period + index));
  const visibleProjects = projects.filter((project) =>
    (!categoryId || project.category_id === categoryId) && project.name.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")),
  );
  const visibleIds = new Set(visibleProjects.map((project) => project.id));
  const liveItems: TimelineItem[] = boardTasks.flatMap((task) => {
    if (!task.dueDate || !task.projectId || !visibleIds.has(task.projectId)) return [];
    const due = new Date(`${task.dueDate}T12:00:00`);
    const begin = new Date(due.getTime() - 3 * WEEK);
    return [{
      id: task.id,
      projectId: task.projectId,
      title: task.title,
      eyebrow: "Tarefa",
      start: begin.toISOString().slice(0, 10),
      end: task.dueDate,
      status: task.status === "done" ? "done" : task.status === "doing" ? "doing" : "todo",
      progress: task.status === "done" ? 100 : task.status === "doing" ? 60 : 0,
    }];
  });
  const items = previewItems ?? (liveItems.length ? liveItems : visibleProjects.flatMap((project) => project.deadline ? [{
    id: `project-${project.id}`,
    projectId: project.id,
    title: project.name,
    eyebrow: "Projeto",
    start: project.created_at.slice(0, 10),
    end: project.deadline,
    status: project.status === "done" ? "done" : project.progress > 0 ? "doing" : "todo",
    progress: project.progress,
  }] : []));
  const visibleItems = items.filter((item) => visibleIds.has(item.projectId) && new Date(`${item.end}T12:00:00`) >= start && new Date(`${item.start}T12:00:00`) < end);
  const selectedItem = visibleItems.find((item) => item.id === selectedId);
  const selectedProject = selectedItem ? projects.find((project) => project.id === selectedItem.projectId) : undefined;
  const todayPosition = dayPosition(now.toISOString().slice(0, 10), start, end);
  const inPeriod = now >= start && now < end;
  const todayMonth = now.getFullYear() === periodYear ? now.getMonth() - period : -1;

  function shiftPeriod(direction: number) {
    const next = monthDate(periodYear, period + direction * 6);
    setPeriod(next.getMonth());
    setPeriodYear(next.getFullYear());
  }

  return (
    <section aria-labelledby="timeline-title" className="flex min-h-[810px] w-full flex-col gap-4 rounded-[30px] bg-[#fafbf8] p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="timeline-title" className="text-[22px] font-normal leading-7 text-[#171916]">Linha do tempo</h2>
        <div className="flex items-center gap-2">
          {searchOpen && <input autoFocus aria-label="Buscar projeto" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar projeto" className="h-9 w-40 rounded-full border border-[#e2e5de] bg-white px-3 text-sm outline-none focus:border-[#191c18]" />}
          <button type="button" onClick={() => setSearchOpen((open) => !open)} aria-label={searchOpen ? "Fechar busca" : "Buscar projeto"} className="flex size-9 items-center justify-center rounded-full bg-white text-[#191c18] hover:bg-[#f0f1ed]"><Icon name={searchOpen ? "close" : "search"} size={20} /></button>
          <button type="button" onClick={() => setFilterOpen((open) => !open)} aria-label="Filtrar projetos" aria-pressed={filterOpen} className={`flex size-9 items-center justify-center rounded-full ${filterOpen ? "bg-[#e8ebe5]" : "bg-white"} text-[#191c18] hover:bg-[#f0f1ed]`}><Icon name="tune" size={20} /></button>
          <div className="flex items-center gap-0.5 rounded-full bg-[#f0f1ed] p-1" role="group" aria-label="Modo de visualização">
            <Link href="/projetos" className="hidden h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium text-[#171916] sm:flex"><Icon name="list" size={20} />Lista</Link>
            <Link href="/kanban" className="hidden h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium text-[#171916] sm:flex"><Icon name="view_kanban" size={20} />Kanban</Link>
            <span aria-current="page" className="flex h-9 items-center gap-2 rounded-full bg-[#191c18] px-3.5 text-sm font-medium text-white"><Icon name="timeline" size={20} />Roadmap</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" aria-label="Filtrar por categoria">
          <button type="button" onClick={() => setCategoryId(null)} aria-pressed={!categoryId} className={`h-9 rounded-full px-[18px] text-sm font-medium ${!categoryId ? "bg-[#191c18] text-white" : "bg-[#f0f1ed] text-[#171916]"}`}>Todos os projetos</button>
          {categories.map((category) => <button key={category.id} type="button" onClick={() => setCategoryId(category.id)} aria-pressed={categoryId === category.id} className={`h-9 rounded-full px-[18px] text-sm font-medium ${categoryId === category.id ? "bg-[#191c18] text-white" : "bg-[#f0f1ed] text-[#171916]"}`}>{category.name}</button>)}
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-[#171916]">
          <button type="button" onClick={() => { setPeriod(Math.floor(now.getMonth() / 6) * 6); setPeriodYear(now.getFullYear()); }} className="h-9 rounded-full bg-[#f0f1ed] px-4">Hoje</button>
          <button type="button" onClick={() => shiftPeriod(-1)} aria-label="Período anterior" className="flex size-9 items-center justify-center rounded-full bg-white hover:bg-[#f0f1ed]"><Icon name="chevron_left" size={20} /></button>
          <span aria-live="polite" className="min-w-[112px] text-center">{monthRangeLabel(start, monthDate(end.getFullYear(), end.getMonth() - 1))}</span>
          <button type="button" onClick={() => shiftPeriod(1)} aria-label="Próximo período" className="flex size-9 items-center justify-center rounded-full bg-white hover:bg-[#f0f1ed]"><Icon name="chevron_right" size={20} /></button>
        </div>
      </div>

      {filterOpen && <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#f0f1ed] px-4 py-3 text-xs text-[#777b74]"><span className="font-medium text-[#171916]">Exibir</span><span>Projetos com tarefas e prazos no período selecionado</span></div>}

      {!previewProjects && isPending ? <p role="status" className="py-8 text-center text-sm text-[#777b74]">Carregando projetos…</p> : !previewProjects && isError ? <div role="alert" className="py-8 text-center"><p className="mb-3 text-sm text-[#171916]">Não foi possível carregar a linha do tempo.</p><button type="button" onClick={() => refetch()} className="text-sm font-medium text-primary">Tentar de novo</button></div> : (
        <div className="overflow-x-auto rounded-[24px] bg-[#f0f1ed]">
          <div className="min-w-[820px]">
            <div className="grid h-[43px] items-center text-xs font-medium text-[#777b74]" style={{ gridTemplateColumns: `${LABEL_WIDTH}px minmax(0, 1fr)` }}>
              <div className="px-5">Projetos</div>
              <div className="grid h-full grid-cols-6 items-center">
                {months.map((month, index) => <div key={`${month.getFullYear()}-${month.getMonth()}`} className={`flex h-full items-center border-l border-[#e2e5de] px-3 ${index === todayMonth ? "text-[#171916]" : ""}`}>{MONTHS[month.getMonth()]}</div>)}
              </div>
            </div>
            <div className="relative pb-10">
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0" style={{ left: LABEL_WIDTH }}>
                {todayMonth >= 0 && <div className="absolute bottom-2 top-2 rounded-2xl bg-white/55" style={{ left: `${todayMonth / 6 * 100}%`, width: `${100 / 6}%` }} />}
                {months.map((month, index) => <div key={`gridline-${month.getMonth()}`} className="absolute inset-y-0 border-l border-[#e2e5de]" style={{ left: `${index / 6 * 100}%` }} />)}
                {inPeriod && <div className="absolute bottom-[42px] top-0 z-[2] border-l-2 border-[#191c18]" style={{ left: `${todayPosition * 100}%` }}><span className="absolute -left-[5px] -top-[4px] size-[10px] rounded-full bg-[#191c18]" /></div>}
              </div>
              {visibleProjects.length ? visibleProjects.map((project) => {
                const projectItems = visibleItems.filter((item) => item.projectId === project.id);
                const projectHref = project.href ?? `/projetos/${project.id}`;
                return <div key={project.id} className="relative grid h-[106px] border-t border-[#e2e5de]/70" style={{ gridTemplateColumns: `${LABEL_WIDTH}px minmax(0, 1fr)` }}>
                  <Link href={projectHref} className="z-[4] flex min-w-0 items-center gap-2 pl-5 pr-2 text-sm font-medium text-[#171916] hover:underline" title={project.name}>
                    <span className="truncate">{project.name}</span>{project.name === "Site pessoal" && <Icon name="star" size={20} className="shrink-0" />}
                  </Link>
                  <div className="relative">
                    {projectItems.map((item) => <TimelineCard key={item.id} item={item} start={start} end={end} onSelect={() => setSelectedId(item.id)} />)}
                  </div>
                </div>;
              }) : <p className="p-8 text-center text-sm text-[#777b74]">Nenhum projeto para este período e filtro.</p>}
              {selectedItem && selectedProject && <SelectedDelivery item={selectedItem} project={selectedProject} close={() => setSelectedId(null)} href={selectedProject.href ?? `/projetos/${selectedProject.id}`} />}
              {inPeriod && <span className="pointer-events-none absolute bottom-1 z-[5] rounded-full bg-[#191c18] px-3 py-1.5 text-[11px] text-white" style={{ left: `calc(${LABEL_WIDTH}px + (100% - ${LABEL_WIDTH}px) * ${todayPosition})`, transform: "translateX(-50%)" }}>Hoje · {now.getDate()} {MONTHS[now.getMonth()].toLocaleLowerCase("pt-BR")}</span>}
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#777b74]">
        <span className="flex items-center gap-1"><Icon name="info" size={20} /> Arraste as bordas de uma entrega para ajustar as datas.</span>
        <div className="flex gap-4" aria-label="Legenda de status"><span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#a5ed52]" />Feito</span><span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#56c4eb]" />Fazendo</span><span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#ffcf35]" />A fazer</span><span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#191c18]" />Marco</span></div>
      </div>
    </section>
  );
}
