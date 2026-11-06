import type { Database } from "@/lib/supabase/database.types";
import type { DomainStage } from "@/lib/domain/types";
import { deleteWithAttachmentFiles } from "./attachments";
import { check, must, toDomainStage, type Sb } from "./mappers";

export type StageInput = {
  projectId: string;
  name: string;
  /** Padrão: depois da última etapa do projeto. */
  position?: number;
  estWeeks?: number | null;
};

export type StagePatch = {
  name?: string;
  position?: number;
  estWeeks?: number | null;
  estStart?: string | null;
  estEnd?: string | null;
};

async function nextStagePosition(sb: Sb, projectId: string): Promise<number> {
  const rows = must(
    await sb
      .from("stages")
      .select("position")
      .eq("project_id", projectId)
      .order("position", { ascending: false })
      .limit(1),
  );
  return rows.length ? rows[0].position + 1 : 0;
}

export async function createStage(
  sb: Sb,
  input: StageInput,
): Promise<DomainStage> {
  const position =
    input.position ?? (await nextStagePosition(sb, input.projectId));
  const row = must(
    await sb
      .from("stages")
      .insert({
        project_id: input.projectId,
        name: input.name,
        position,
        est_weeks: input.estWeeks ?? null,
      })
      .select()
      .single(),
  );
  return toDomainStage(row);
}

export async function updateStage(
  sb: Sb,
  id: string,
  patch: StagePatch,
): Promise<DomainStage> {
  const update: Database["public"]["Tables"]["stages"]["Update"] = {};
  if (patch.name !== undefined) update.name = patch.name;
  if (patch.position !== undefined) update.position = patch.position;
  if (patch.estWeeks !== undefined) update.est_weeks = patch.estWeeks;
  if (patch.estStart !== undefined) update.est_start = patch.estStart;
  if (patch.estEnd !== undefined) update.est_end = patch.estEnd;
  const row = must(
    await sb.from("stages").update(update).eq("id", id).select().single(),
  );
  return toDomainStage(row);
}

/**
 * Apaga a etapa; as tarefas dela caem em cascata (com evento `deleted`) e os
 * arquivos anexados a elas saem do Storage.
 */
export async function deleteStage(sb: Sb, id: string): Promise<void> {
  await deleteWithAttachmentFiles(sb, { stageId: id }, async () =>
    check(await sb.from("stages").delete().eq("id", id)),
  );
}

/** Grava `position` = índice na ordem dada. */
export async function reorderStages(
  sb: Sb,
  projectId: string,
  orderedIds: string[],
): Promise<void> {
  const results = await Promise.all(
    orderedIds.map((id, position) =>
      sb
        .from("stages")
        .update({ position })
        .eq("id", id)
        .eq("project_id", projectId),
    ),
  );
  results.forEach(check);
}
