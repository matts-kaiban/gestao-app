import type { Metadata } from "next";
import { GeneralKanban } from "@/components/tasks/GeneralKanban";

export const metadata: Metadata = { title: "Kanban · Gestão App" };

export default function KanbanPage() {
  return (
    <div className="flex w-full flex-col gap-6 pb-8">
      <GeneralKanban />
    </div>
  );
}
