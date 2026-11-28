import { Suspense } from "react";
import { Providers } from "@/components/providers";
import { ProjectTimeline } from "@/components/projects/ProjectTimeline";
import type { TimelineCategory, TimelineProject } from "@/components/projects/ProjectTimeline";

export const metadata = { title: "Prévia do Workspace · Gestão App" };

const categories: TimelineCategory[] = [
  { id: "design", name: "Design" },
  { id: "development", name: "Desenvolvimento" },
  { id: "studies", name: "Estudos" },
];

const projects: TimelineProject[] = [
  { id: "portfolio", name: "Portfolio", progress: 60, status: "active", created_at: "2026-07-01T12:00:00Z", deadline: "2026-12-20", category_id: "design", href: "/workspace-preview" },
  { id: "personal-site", name: "Site pessoal", progress: 45, status: "active", created_at: "2026-07-13T12:00:00Z", deadline: "2026-12-18", category_id: "development", href: "/workspace-preview" },
  { id: "gestao-app", name: "Gestão App", progress: 72, status: "active", created_at: "2026-08-03T12:00:00Z", deadline: "2026-12-12", category_id: "development", href: "/workspace-preview" },
  { id: "design-system", name: "Design System", progress: 54, status: "active", created_at: "2026-08-24T12:00:00Z", deadline: "2026-12-03", category_id: "design", href: "/workspace-preview" },
  { id: "studies", name: "Estudos", progress: 18, status: "active", created_at: "2026-07-20T12:00:00Z", deadline: "2026-12-28", category_id: "studies", href: "/workspace-preview" },
];

const items = [
  { id: "references", projectId: "portfolio", eyebrow: "Discovery", title: "Referências", start: "2026-07-08", end: "2026-08-13", status: "done" as const },
  { id: "wireframe", projectId: "portfolio", eyebrow: "Discovery", title: "Wireframe", start: "2026-08-17", end: "2026-09-15", status: "done" as const },
  { id: "about", projectId: "portfolio", eyebrow: "Seções · 60%", title: "Seção “Sobre”", start: "2026-09-20", end: "2026-11-20", status: "doing" as const, progress: 60, selected: true, checklist: [{ label: "Texto de apresentação", done: true }, { label: "Foto e mini bio", done: true }, { label: "Ajustes no mobile", done: false }] },
  { id: "publication", projectId: "portfolio", eyebrow: "Deploy", title: "Publicação", start: "2026-11-20", end: "2026-12-30", status: "todo" as const },
  { id: "visual-identity", projectId: "personal-site", eyebrow: "Logo, cores e tipografia", title: "Identidade visual", start: "2026-07-14", end: "2026-09-02", status: "done" as const },
  { id: "development", projectId: "personal-site", eyebrow: "Next.js + CMS · 45%", title: "Desenvolvimento", start: "2026-09-07", end: "2026-11-23", status: "doing" as const, progress: 45 },
  { id: "launch", projectId: "personal-site", eyebrow: "Marco", title: "Lançamento", start: "2026-12-12", end: "2026-12-12", status: "milestone" as const },
  { id: "research", projectId: "gestao-app", eyebrow: "Entrevistas", title: "Pesquisa", start: "2026-07-01", end: "2026-08-03", status: "done" as const },
  { id: "flows", projectId: "gestao-app", eyebrow: "Jornadas principais", title: "Fluxos", start: "2026-08-05", end: "2026-09-09", status: "done" as const },
  { id: "usability", projectId: "gestao-app", eyebrow: "Testes · 72%", title: "Testes de usabilidade", start: "2026-09-15", end: "2026-11-18", status: "doing" as const, progress: 72 },
  { id: "accessibility", projectId: "gestao-app", eyebrow: "WCAG 2.2", title: "Acessibilidade", start: "2026-11-23", end: "2026-12-30", status: "todo" as const },
  { id: "tokens", projectId: "design-system", eyebrow: "Cores e tipografia", title: "Tokens", start: "2026-08-10", end: "2026-09-16", status: "done" as const },
  { id: "components", projectId: "design-system", eyebrow: "Botões, campos · 54%", title: "Componentes", start: "2026-09-18", end: "2026-11-18", status: "doing" as const, progress: 54 },
  { id: "documentation", projectId: "design-system", eyebrow: "Guidelines", title: "Documentação", start: "2026-11-21", end: "2026-12-30", status: "todo" as const },
  { id: "motion-course", projectId: "studies", eyebrow: "Certificado emitido", title: "Curso de motion", start: "2026-07-20", end: "2026-08-30", status: "done" as const },
  { id: "wcag-course", projectId: "studies", eyebrow: "WCAG 2.2", title: "Acessibilidade", start: "2026-11-19", end: "2026-12-29", status: "todo" as const },
];

export default function WorkspacePreviewPage() {
  return (
    <main className="min-h-screen w-full bg-white">
      <div className="mx-auto min-h-[810px] w-full max-w-[1024px] bg-[#fafbf8]">
        <Providers>
          <Suspense fallback={<p role="status" className="text-body-m text-on-surface-variant">Carregando prévia…</p>}>
            <ProjectTimeline previewProjects={projects} previewCategories={categories} previewItems={items} previewToday="2026-11-08" />
          </Suspense>
        </Providers>
      </div>
    </main>
  );
}
