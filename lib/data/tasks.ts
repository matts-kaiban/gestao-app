import type { Database, Json } from "@/lib/supabase/database.types";
import type {
  DomainTask,
  Recurrence,
  TaskStatus,
  Weight,
} from "@/lib/domain/types";
import { deleteWithAttachmentFiles } from "./attachments";
import {
  check,
  must,
  TASK_COLUMNS,
  toDomainTask,
  type Sb,
  type TaskOrigin,
  type TaskRow,
} from "./mappers";
import { touchSessionQuietly } from "./sessions";

type TaskUpdate = Database["public"]["Tables"]["tasks"]["Update"];

export type TaskInput = {
  title: string;
  /** Sem projeto = tarefa avulsa. */
  projectId?: string | null;
  /** Precisa ser uma etapa do mesmo projeto (FK composta no banco). */
  stageId?: string | null;
  weight?: Weight;
  status?: TaskStatus;
  /** Padrão: depois da última tarefa da mesma etapa (ou do projeto/avulsas). */
  position?: number;
  dueDate?: string | null;
  recurrence?: Recurrence | null;
  waitingOn?: string | null;
  origin?: TaskOrigin;
  aiSuggestionId?: string | null;
};

export type TaskPatch = {
  title?: string;
  weight?: Weight;
  /** `done` grava `completed_at` agora; `todo`/`doing` limpam. */
  status?: TaskStatus;
  position?: number;
  dueDate?: string | null;
  recurrence?: Recurrence | null;
  waitingOn?: string | null;
  descriptionText?: string | null;
  descriptionJson?: Json | null;
  /** Mudar o projeto sem informar `stageId` tira a tarefa da etapa. */
  projectId?: string | null;
  stageId?: string | null;
};

async function nextTaskPosition(
  sb: Sb,
  projectId: string | null,
  stageId: string | null,
): Promise<number> {
  let query = sb.from("tasks").select("position");
  if (stageId) query = query.eq("stage_id", stageId);
  else if (projectId)
    query = query.eq("project_id", projectId).is("stage_id", null);
  else query = query.is("project_id", null);
  const rows = must(
    await query.order("position", { ascending: false }).limit(1),
  );
  return rows.length ? rows[0].position + 1 : 0;
}

export async function createTask(
  sb: Sb,
  input: TaskInput,
): Promise<DomainTask> {
  const projectId = input.projectId ?? null;
  const stageId = input.stageId ?? null;
  const status = input.status ?? "todo";
  const position =
    input.position ?? (await nextTaskPosition(sb, projectId, stageId));
  const row = must(
    await sb
      .from("tasks")
      .insert({
        title: input.title,
        project_id: projectId,
        stage_id: stageId,
        weight: input.weight ?? 1,
        status,
        position,
        due_date: input.dueDate ?? null,
        recurrence: input.recurrence ?? null,
        waiting_on: input.waitingOn ?? null,
        origin: input.origin ?? "user",
        ai_suggestion_id: input.aiSuggestionId ?? null,
        completed_at: status === "done" ? new Date().toISOString() : null,
      })
      .select(TASK_COLUMNS)
      .single(),
  );
  touchSessionQuietly(sb, row.project_id);
  return toDomainTask(row);
}

export async function updateTask(
  sb: Sb,
  id: string,
  patch: TaskPatch,
): Promise<DomainTask> {
  const update: TaskUpdate = {};
  if (patch.title !== undefined) update.title = patch.title;
  if (patch.weight !== undefined) update.weight = patch.weight;
  if (patch.status !== undefined) {
    update.status = patch.status;
    update.completed_at =
      patch.status === "done" ? new Date().toISOString() : null;
  }
  if (patch.position !== undefined) update.position = patch.position;
  if (patch.dueDate !== undefined) update.due_date = patch.dueDate;
  if (patch.recurrence !== undefined) update.recurrence = patch.recurrence;
  if (patch.waitingOn !== undefined) update.waiting_on = patch.waitingOn;
  if (patch.descriptionText !== undefined)
    update.description_text = patch.descriptionText;
  if (patch.descriptionJson !== undefined)
    update.description_json = patch.descriptionJson;
  if (patch.projectId !== undefined) {
    update.project_id = patch.projectId;
    // A etapa precisa ser do mesmo projeto: muda junto, no mesmo UPDATE.
    update.stage_id = patch.stageId ?? null;
  } else if (patch.stageId !== undefined) {
    update.stage_id = patch.stageId;
  }

  const row = must(
    await sb
      .from("tasks")
      .update(update)
      .eq("id", id)
      .select(TASK_COLUMNS)
      .single(),
  );
  touchSessionQuietly(sb, row.project_id);
  return toDomainTask(row);
}

/** Tarefa com tudo o que o painel de detalhe edita. */
export type TaskDetail = DomainTask & {
  /** null = não está aguardando; "" = aguardando, sem dizer quem. */
  waitingOn: string | null;
  descriptionJson: Json | null;
  descriptionText: string | null;
  tagIds: string[];
};

type TaskDetailRow = TaskRow & { task_tags: { tag_id: string }[] };

export async function getTaskDetail(sb: Sb, id: string): Promise<TaskDetail> {
  const row = must(
    await sb
      .from("tasks")
      .select(`${TASK_COLUMNS}, task_tags(tag_id)`)
      .eq("id", id)
      .single(),
  ) as unknown as TaskDetailRow;
  return {
    ...toDomainTask(row),
    waitingOn: row.waiting_on,
    descriptionJson: row.description_json,
    descriptionText: row.description_text,
    tagIds: row.task_tags.map((t) => t.tag_id),
  };
}

/**
 * Apaga a tarefa (o trigger grava o evento `deleted` com a cópia dela) e os
 * arquivos anexados a ela no Storage.
 */
export async function deleteTask(sb: Sb, id: string): Promise<void> {
  // Depois de apagada não dá mais para saber o projeto: lê antes (best effort).
  const projectId = await sb
    .from("tasks")
    .select("project_id")
    .eq("id", id)
    .maybeSingle()
    .then(
      (r) => r.data?.project_id ?? null,
      () => null,
    );
  await deleteWithAttachmentFiles(sb, { taskId: id }, async () =>
    check(await sb.from("tasks").delete().eq("id", id)),
  );
  touchSessionQuietly(sb, projectId);
}

/** Tarefa revisada (título e peso) vinda de uma sugestão da IA. */
export type TaskDraft = { title: string; weight: Weight };

/**
 * Troca a tarefa pelas partes dela (IA9) numa única transação (função
 * `split_task`, migrações 0008/0009): as partes entram na mesma etapa e na
 * posição da original, com `origin = 'ai'`, e a original é apagada (eventos
 * `created` + `deleted`). A PRIMEIRA parte fica com a descrição, a data,
 * "aguardando", as etiquetas e os anexos da original; os arquivos continuam no
 * Storage, no mesmo caminho. Se algo falhar, nada muda. Devolve os ids novos,
 * na ordem.
 */
export async function splitTask(
  sb: Sb,
  taskId: string,
  tasks: TaskDraft[],
  aiSuggestionId?: string | null,
): Promise<string[]> {
  const ids = must(
    await sb.rpc("split_task", {
      p_task_id: taskId,
      p_tasks: tasks.map((t) => ({ title: t.title, weight: t.weight })),
      ...(aiSuggestionId ? { p_ai_suggestion_id: aiSuggestionId } : {}),
    }),
  );
  // As partes estão no mesmo projeto da original: a 1ª diz qual é.
  const projectId = await sb
    .from("tasks")
    .select("project_id")
    .eq("id", ids[0])
    .maybeSingle()
    .then(
      (r) => r.data?.project_id ?? null,
      () => null,
    );
  touchSessionQuietly(sb, projectId);
  return ids;
}

/**
 * Tarefas sugeridas para uma etapa (IA9), no fim dela, com `origin = 'ai'`.
 * Um único insert: ou entram todas, ou nenhuma.
 */
export async function addTasksToStage(
  sb: Sb,
  stageId: string,
  tasks: TaskDraft[],
  aiSuggestionId?: string | null,
): Promise<string[]> {
  if (tasks.length === 0) return [];
  const stage = must(
    await sb.from("stages").select("project_id").eq("id", stageId).single(),
  );
  const start = await nextTaskPosition(sb, stage.project_id, stageId);
  const rows = must(
    await sb
      .from("tasks")
      .insert(
        tasks.map((task, i) => ({
          title: task.title,
          weight: task.weight,
          project_id: stage.project_id,
          stage_id: stageId,
          position: start + i,
          origin: "ai",
          ai_suggestion_id: aiSuggestionId ?? null,
        })),
      )
      .select("id, position"),
  );
  touchSessionQuietly(sb, stage.project_id);
  return [...rows].sort((a, b) => a.position - b.position).map((r) => r.id);
}

/** Marca atividade no projeto da etapa (reordenar e mover tarefas). */
function touchSessionOfStage(sb: Sb, stageId: string): void {
  void (async () => {
    try {
      const { data } = await sb
        .from("stages")
        .select("project_id")
        .eq("id", stageId)
        .maybeSingle();
      touchSessionQuietly(sb, data?.project_id);
    } catch (error) {
      console.warn("[sessão] não foi possível marcar atividade", error);
    }
  })();
}

/**
 * Move a tarefa para outra etapa do mesmo projeto numa única transação (função
 * `move_task`, migração 0007): a etapa de destino fica na ordem de
 * `orderedIds` (que já inclui a tarefa movida) e a de origem é renumerada sem
 * buracos. Etapa de outro projeto ou de outro usuário lança erro e nada muda.
 */
export async function moveTaskToStage(
  sb: Sb,
  id: string,
  stageId: string,
  orderedIds: string[],
): Promise<void> {
  check(
    await sb.rpc("move_task", {
      p_task_id: id,
      p_stage_id: stageId,
      p_ordered_ids: orderedIds,
    }),
  );
  touchSessionOfStage(sb, stageId);
}

/** Grava `position` = índice na ordem dada, dentro da etapa. */
export async function reorderTasks(
  sb: Sb,
  stageId: string,
  orderedIds: string[],
): Promise<void> {
  const results = await Promise.all(
    orderedIds.map((id, position) =>
      sb
        .from("tasks")
        .update({ position })
        .eq("id", id)
        .eq("stage_id", stageId),
    ),
  );
  results.forEach(check);
  touchSessionOfStage(sb, stageId);
}
