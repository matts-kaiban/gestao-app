import type { Metadata } from "next";
import { GeneralKanban } from "@/components/tasks/GeneralKanban";

export const metadata: Metadata = { title: "Kanban · Gestão App" };

export default function KanbanPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
      <h1 className="text-headline-m">Kanban</h1>
      <GeneralKanban />
    </div>
  );
}
