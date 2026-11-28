"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { NewProjectDialog } from "@/components/projects/NewProjectDialog";
import { ProjectList } from "@/components/projects/project-list";
import { ProjectTimeline } from "@/components/projects/ProjectTimeline";
import { Icon } from "@/components/ui/icon";

function ViewLink({ href, active, icon, children }: { href: string; active: boolean; icon: "list" | "view_kanban" | "timeline"; children: string }) {
  return <Link href={href} aria-current={active ? "page" : undefined} className={`flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium ${active ? "bg-[#191c18] text-white" : "text-[#171916] hover:bg-white/70"}`}><Icon name={icon} size={20} />{children}</Link>;
}

export function ProjectsWorkspace() {
  const searchParams = useSearchParams();
  const roadmap = searchParams.get("view") === "roadmap";

  if (roadmap) {
    return <ProjectTimeline />;
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-headline-m">Projetos</h1>
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-full bg-[#f0f1ed] p-1" role="group" aria-label="Modo de visualização">
            <ViewLink href="/projetos" active icon="list">Lista</ViewLink>
            <ViewLink href="/kanban" active={false} icon="view_kanban">Kanban</ViewLink>
            <ViewLink href="/projetos?view=roadmap" active={false} icon="timeline">Roadmap</ViewLink>
          </div>
          <NewProjectDialog />
        </div>
      </div>
      <ProjectList />
    </div>
  );
}
