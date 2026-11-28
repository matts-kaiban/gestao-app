"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CaptureDialog } from "@/components/inbox/CaptureDialog";
import { NewProjectDialog } from "@/components/projects/NewProjectDialog";
import { SearchCommand } from "@/components/search/SearchCommand";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { useProjectBundle } from "@/lib/data/hooks";
import { queryKeys } from "@/lib/data/query-keys";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export type AppHeaderProps = {
  title?: string;
  breadcrumbPage?: string;
};

const ROUTE_TITLES: Record<string, { title: string; breadcrumb: string }> = {
  "/projetos": { title: "Workspace", breadcrumb: "Roadmap" },
  "/design/workspace": { title: "Workspace", breadcrumb: "Roadmap" },
  "/hoje": { title: "Hoje", breadcrumb: "Foco diário" },
  "/design/hoje": { title: "Hoje", breadcrumb: "Foco diário" },
  "/caixa": { title: "Caixa de entrada", breadcrumb: "Triagem" },
  "/design/caixa": { title: "Caixa de entrada", breadcrumb: "Triagem" },
  "/todas": { title: "Todas as Tarefas", breadcrumb: "Visão geral" },
  "/kanban": { title: "Kanban Geral", breadcrumb: "Quadro" },
  "/configuracoes": { title: "Configurações", breadcrumb: "Preferências" },
  "/design/configuracoes": { title: "Configurações", breadcrumb: "Preferências" },
};

/** Caminho da central do projeto: "Workspace / {projeto}", só texto (Figma). */
function ProjectBreadcrumb({
  projectId,
  className,
}: {
  projectId: string;
  className?: string;
}) {
  const { data } = useProjectBundle(projectId);
  return (
    <nav aria-label="Caminho" className={cn("min-w-0", className)}>
      <ol className="flex min-w-0 items-center gap-2.5 text-sm leading-[1.5]">
        <li className="shrink-0">
          <Link
            href="/projetos"
            className="text-[#777b74] transition-colors hover:text-[#171916]"
          >
            Workspace
          </Link>
        </li>
        <li aria-hidden className="shrink-0 text-xs text-[#777b74]">
          /
        </li>
        <li
          aria-current="page"
          className="min-w-0 truncate font-medium text-[#171916]"
        >
          {data?.project.name ?? "Projeto"}
        </li>
      </ol>
    </nav>
  );
}

export function AppHeader({ title, breadcrumbPage }: AppHeaderProps) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [captureOpen, setCaptureOpen] = useState(false);

  const routeInfo = ROUTE_TITLES[pathname] ?? {
    title: title || "Workspace",
    breadcrumb: breadcrumbPage || "Roadmap",
  };

  const displayTitle = title || routeInfo.title;
  const projectId = /^\/projetos\/([^/]+)$/.exec(pathname)?.[1];
  const isProjectDetailRoute =
    pathname.startsWith("/projetos/") && pathname !== "/projetos";
  const isWorkspaceRoute =
    pathname === "/projetos" || pathname.startsWith("/design/workspace");

  return (
    <header className="flex flex-col gap-5 pt-1 pb-6">
      {/* Linha 1: Busca Global Central e Utilitários (alinhada ao topo do Figma) */}
      <div className="relative flex items-center justify-between gap-4 min-h-[48px]">
        {/* Central do projeto: caminho "Workspace / Projeto"; nas outras
            telas, espaçador para centralizar a busca como no Figma. */}
        {projectId ? (
          <ProjectBreadcrumb
            projectId={projectId}
            className="hidden md:flex md:w-[220px] lg:w-[260px]"
          />
        ) : (
          <div className="hidden md:block w-[92px]" aria-hidden="true" />
        )}

        {/* Busca Global Central (Abre modal de comando ⌘K) */}
        <div className="min-w-0 flex-1 max-w-[460px] mx-auto">
          <SearchCommand
            className="w-full"
            trigger={
              <div className="group flex w-full items-center justify-between gap-3 rounded-full bg-white px-2.5 py-2 shadow-2xs border border-black/5 transition-all hover:border-black/15 cursor-pointer">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f0f1ed] text-[#171916] group-hover:bg-[#e4e6e0] transition-colors">
                    <Icon name="search" size={20} />
                  </div>
                  <span className="text-xs sm:text-[13px] text-[#777b74] select-none truncate">
                    Buscar tarefas, projetos ou notas
                  </span>
                </div>
                <div className="flex items-center gap-1 pr-1.5">
                  <span className="font-sans text-[11px] text-[#777b74] hidden sm:inline-block">
                    ⌘ K
                  </span>
                  <Icon name="expand_more" size={20} className="text-[#777b74]" />
                </div>
              </div>
            }
          />
        </div>

        {/* Utilitários: Notificações e Perfil */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            aria-label="Notificações"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#171916] shadow-2xs border border-black/5 hover:bg-black/5 transition-colors"
          >
            <Icon name="notifications" size={20} />
          </button>
          <div
            title="Matheus Simões"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#dfe4d7] text-[#171916] font-semibold text-xs tracking-wider shadow-2xs select-none"
          >
            EU
          </div>
        </div>
      </div>

      {projectId && (
        <ProjectBreadcrumb projectId={projectId} className="flex md:hidden" />
      )}

      {/* Linha 2: Título da Página, Período e Ações Rápidas */}
      {!isProjectDetailRoute && (
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          {/* Identidade da Tela / Workspace */}
          <div className="flex items-center gap-5">
            <h1 className="text-[38px] leading-none font-normal tracking-tight text-[#171916]">
              {displayTitle}
            </h1>

            {/* Badge de Período do Semestre */}
            {isWorkspaceRoute && (
              <div className="flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-[#171916] shadow-2xs border border-black/5 hover:bg-[#fafbf8] transition-colors select-none">
                <span className="h-2 w-2 rounded-full bg-[#54bfed]" />
                <span>2º semestre 2026</span>
              </div>
            )}
          </div>

          {/* Ações do Topo (exclusivas do Workspace no Figma) */}
          {isWorkspaceRoute && (
            <div className="flex items-center gap-2.5">
              {/* Botão Capturar */}
              <button
                type="button"
                onClick={() => setCaptureOpen(true)}
                className="flex items-center gap-1.5 rounded-full bg-[#e6e8e2] px-4.5 py-2.5 text-[13px] font-medium text-[#171916] hover:bg-[#dcdfd7] transition-colors cursor-pointer"
              >
                <Icon name="add" size={20} />
                <span>Capturar</span>
              </button>

              {/* Botão Novo Projeto */}
              <NewProjectDialog
                trigger={
                  <span className="flex items-center gap-1.5 rounded-full bg-[#191c18] px-5 py-2.5 text-[13px] font-medium text-white shadow-xs hover:bg-black transition-colors cursor-pointer">
                    <Icon name="add" size={20} className="text-white" />
                    <span>Novo projeto</span>
                  </span>
                }
              />

              {/* Menu de mais opções */}
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label="Mais opções"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#171916] shadow-2xs border border-black/5 hover:bg-black/5 transition-colors cursor-pointer"
                >
                  <Icon name="more_vert" size={20} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setCaptureOpen(true)}>
                    <Icon name="inbox" />
                    Capturar ideia
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href="/todas" />}>
                    <Icon name="checklist" />
                    Todas as tarefas
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href="/kanban" />}>
                    <Icon name="view_kanban" />
                    Kanban geral
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href="/configuracoes" />}>
                    <Icon name="settings" />
                    Configurações
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>
      )}

      <CaptureDialog
        open={captureOpen}
        onOpenChange={setCaptureOpen}
        onSaved={() => {
          setCaptureOpen(false);
          toast("Ideia salva na caixa de entrada");
          void queryClient.invalidateQueries({ queryKey: queryKeys.inbox.all });
        }}
      />
    </header>
  );
}
