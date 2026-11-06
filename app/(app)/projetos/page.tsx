import type { Metadata } from "next";
import { ProjectList } from "@/components/projects/project-list";

export const metadata: Metadata = { title: "Projetos · Gestão App" };

export default function ProjetosPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
      <h1 className="text-headline-m">Projetos</h1>
      <ProjectList />
    </div>
  );
}
