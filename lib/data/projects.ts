import type { Database } from "@/lib/supabase/database.types";
import { projectProgress, type ProgressTask } from "@/lib/domain/progress";
import type { DomainStage, DomainTask, Weight } from "@/lib/domain/types";
import { deleteWithAttachmentFiles } from "./attachments";
import {
  check,
  must,
  PROJECT_COLUMNS,
  TASK_COLUMNS,
  toDomainStage,
  toDomainTask,
  toProgressTask,
  type ProjectLinkRow,
  type ProjectRow,
  type ProjectStatus,
  type ResumeNoteRow,
  type Sb,
  type TaskOrigin,
} from "./mappers";

export type { ProjectStatus } from "./mappers";

type ProjectUpdate = Database["public"]["Tables"]["projects"]["Update"];

/** Status que saem das visões principais e ficam no filtro "Encerrados" (G3). */
export const CLOSED_PROJECT_STATUSES: ProjectStatus[] = ["done", "archived"];

export type ProjectWithProgress = ProjectRow & { progress: number };

export type ProjectBundle = {
  project: ProjectRow;
  stages: DomainStage[];
  tasks: DomainTask[];
  links: ProjectLinkRow[];
  latestNote: ResumeNoteRow | null;
};

export type ProjectInput = {
  name: string;
  categoryId?: string | null;
  deadline?: string | null;
  color?: string | null;
  icon?: string | null;
  /** true = o projeto nasce fora da IA ("Não enviar para a IA", TRD 5.4). */
  aiDisabled?: boolean;
};

/** Estrutura vinda da IA ou de um modelo, na ordem em que será criada. */
export type StructureInput = {
  name: string;
  categoryId?: string | null;
  deadline?: string | null;
  /** Só na criação: projeto nascido de um modelo sigiloso fica fora da IA. */
  aiDisabled?: boolean;
  stages: {
    name: string;
    estWeeks?: number | null;
    tasks: { title: string; weight: Weight }[];
  }[];
};

/** Status mostrados por padrão na lista de projetos. */
export const DEFAULT_PROJECT_STATUSES: ProjectStatus[] = ["active", "paused"];

/** Linhas por página ao ler tarefas (o max-rows padrão do PostgREST é 1000). */
export const TASK_PAGE_SIZE = 1000;

/** Projetos (padrão: ativos e pausados) com o progresso ponderado de cada um. */
export async function listProjects(
  sb: Sb,
  opts: { status?: ProjectStatus[]; taskPageSize?: number } = {},
): Promise<ProjectWithProgress[]> {
  const statuses = opts.status ?? DEFAULT_PROJECT_STATUSES;
  const projects = must(
    await sb
      .from("projects")
      .select(PROJECT_COLUMNS)
      .in("status", statuses)
      .order("created_at", { ascending: true }),
  );
  if (projects.length === 0) return [];

  const byProject = await progressTasksByProject(
    sb,
    statuses,
    opts.taskPageSize ?? TASK_PAGE_SIZE,
  );
  return projects.map((project) => ({
    ...project,
    progress: projectProgress(byProject.get(project.id) ?? []),
  }));
}

/**
 * Tarefas (só os campos do progresso) dos projetos com esses status, agrupadas
 * por projeto. O filtro vai pelo join com `projects` (URL curta, sem lista de
 * ids) e a leitura é paginada até o total contado, para o max-rows do PostgREST
 * nunca cortar linhas em silêncio.
 */
async function progressTasksByProject(
  sb: Sb,
  statuses: ProjectStatus[],
  pageSize: number,
): Promise<Map<string, ProgressTask[]>> {
  const byProject = new Map<string, ProgressTask[]>();
  let total = Infinity;
  for (let from = 0; from < total;) {
    const { data, error, count } = await sb
      .from("tasks")
      .select(
        "id, project_id, weight, status, recurrence, projects!inner(status)",
        {
          count: "exact",
        },
      )
      .in("projects.status", statuses)
      .order("id")
      .range(from, from + pageSize - 1);
    if (error) throw error;
    if (count === null) throw new Error("O Supabase não devolveu a contagem");
    total = count;
    if (data.length === 0) break;
    from += data.length;
    for (const row of data) {
      const list = byProject.get(row.project_id!) ?? [];
      list.push(toProgressTask(row));
      byProject.set(row.project_id!, list);
    }
  }
  return byProject;
}

/** Tudo o que a central do projeto precisa, em consultas paralelas. */
export async function getProjectBundle(
  sb: Sb,
  id: string,
): Promise<ProjectBundle> {
  const [project, stages, tasks, links, notes] = await Promise.all([
    sb.from("projects").select(PROJECT_COLUMNS).eq("id", id).single(),
    sb.from("stages").select("*").eq("project_id", id).order("position"),
    sb
      .from("tasks")
      .select(TASK_COLUMNS)
      .eq("project_id", id)
      .order("position")
      .order("created_at"),
    sb.from("project_links").select("*").eq("project_id", id).order("position"),
    sb
      .from("resume_notes")
      .select("*")
      .eq("project_id", id)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  return {
    project: must(project),
    stages: must(stages).map(toDomainStage),
    tasks: must(tasks).map(toDomainTask),
    links: must(links),
    latestNote: must(notes)[0] ?? null,
  };
}

export async function createProject(
  sb: Sb,
  input: ProjectInput,
): Promise<string> {
  const row = must(
    await sb
      .from("projects")
      .insert({
        name: input.name,
        category_id: input.categoryId ?? null,
        deadline: input.deadline ?? null,
        color: input.color ?? null,
        ...(input.icon ? { icon: input.icon } : {}),
        ...(input.aiDisabled ? { ai_disabled: true } : {}),
      })
      .select("id")
      .single(),
  );
  return row.id;
}

export type ProjectPatch = {
  name?: string;
  categoryId?: string | null;
  deadline?: string | null;
  icon?: string | null;
  /** `done` grava `completed_at` agora; `active`/`paused` limpam; `archived` mantém. */
  status?: ProjectStatus;
  /** true = o projeto nunca vai para a IA, nem como referência (TRD 5.4). */
  aiDisabled?: boolean;
};

export async function updateProject(
  sb: Sb,
  id: string,
  patch: ProjectPatch,
): Promise<ProjectRow> {
  const update: ProjectUpdate = {};
  if (patch.name !== undefined) update.name = patch.name;
  if (patch.categoryId !== undefined) update.category_id = patch.categoryId;
  if (patch.deadline !== undefined) update.deadline = patch.deadline;
  if (patch.icon !== undefined) update.icon = patch.icon;
  if (patch.aiDisabled !== undefined) update.ai_disabled = patch.aiDisabled;
  if (patch.status !== undefined) {
    update.status = patch.status;
    if (patch.status === "done") update.completed_at = new Date().toISOString();
    else if (patch.status !== "archived") update.completed_at = null;
  }
  return must(
    await sb
      .from("projects")
      .update(update)
      .eq("id", id)
      .select(PROJECT_COLUMNS)
      .single(),
  );
}

export type ProjectLinkInput = {
  projectId: string;
  url: string;
  label?: string | null;
};

/** Link de apoio (Figma, Drive, repositório…), depois do último do projeto. */
export async function createProjectLink(
  sb: Sb,
  input: ProjectLinkInput,
): Promise<ProjectLinkRow> {
  const last = must(
    await sb
      .from("project_links")
      .select("position")
      .eq("project_id", input.projectId)
      .order("position", { ascending: false })
      .limit(1),
  );
  return must(
    await sb
      .from("project_links")
      .insert({
        project_id: input.projectId,
        url: input.url,
        label: input.label ?? null,
        position: last.length ? last[0].position + 1 : 0,
      })
      .select()
      .single(),
  );
}

export async function deleteProjectLink(sb: Sb, id: string): Promise<void> {
  check(await sb.from("project_links").delete().eq("id", id));
}

/**
 * Apaga o projeto: etapas, tarefas, links e notas caem em cascata no banco, e
 * os arquivos anexados às tarefas saem do Storage.
 */
export async function deleteProject(sb: Sb, id: string): Promise<void> {
  await deleteWithAttachmentFiles(sb, { projectId: id }, async () => {
    await sb.from("weekly_focus").delete().eq("project_id", id);
    check(await sb.from("projects").delete().eq("id", id));
  });
}

/**
 * Cria projeto, etapas e tarefas em sequência (posições 0, 1, 2… na ordem dada).
 * Se qualquer inserção falhar, apaga o projeto (a cascata limpa o resto) e relança o erro.
 */
export async function createProjectFromStructure(
  sb: Sb,
  s: StructureInput,
  origin: TaskOrigin,
  aiSuggestionId?: string,
): Promise<string> {
  const projectId = await createProject(sb, {
    name: s.name,
    categoryId: s.categoryId,
    deadline: s.deadline,
    aiDisabled: s.aiDisabled,
  });
  try {
    for (const [stagePosition, stage] of s.stages.entries()) {
      const { id: stageId } = must(
        await sb
          .from("stages")
          .insert({
            project_id: projectId,
            name: stage.name,
            position: stagePosition,
            est_weeks: stage.estWeeks ?? null,
          })
          .select("id")
          .single(),
      );
      if (stage.tasks.length === 0) continue;
      check(
        await sb.from("tasks").insert(
          stage.tasks.map((task, position) => ({
            project_id: projectId,
            stage_id: stageId,
            title: task.title,
            weight: task.weight,
            position,
            origin,
            ai_suggestion_id: aiSuggestionId ?? null,
          })),
        ),
      );
    }
  } catch (error) {
    await rollbackProject(sb, projectId);
    throw error;
  }
  return projectId;
}

/** Desfaz a criação; se nem isso der certo, avisa no console com o id do órfão. */
async function rollbackProject(sb: Sb, projectId: string): Promise<void> {
  let rollbackError: unknown;
  try {
    rollbackError = (await sb.from("projects").delete().eq("id", projectId))
      .error;
  } catch (e) {
    rollbackError = e;
  }
  if (rollbackError) {
    console.error(
      `[createProjectFromStructure] Falha ao desfazer: o projeto ${projectId} ficou órfão.`,
      rollbackError,
    );
  }
}
