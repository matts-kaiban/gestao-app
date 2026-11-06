import { projectProgress } from "@/lib/domain/progress";
import type { DomainStage, DomainTask, Weight } from "@/lib/domain/types";
import {
  check,
  must,
  PROJECT_COLUMNS,
  TASK_COLUMNS,
  toDomainStage,
  toDomainTask,
  type ProjectLinkRow,
  type ProjectRow,
  type ProjectStatus,
  type ResumeNoteRow,
  type Sb,
  type TaskOrigin,
} from "./mappers";

export type { ProjectStatus } from "./mappers";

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
};

/** Estrutura vinda da IA ou de um modelo, na ordem em que será criada. */
export type StructureInput = {
  name: string;
  categoryId?: string | null;
  deadline?: string | null;
  stages: {
    name: string;
    estWeeks?: number | null;
    tasks: { title: string; weight: Weight }[];
  }[];
};

/** Status mostrados por padrão na lista de projetos. */
export const DEFAULT_PROJECT_STATUSES: ProjectStatus[] = ["active", "paused"];

/** Projetos (padrão: ativos e pausados) com o progresso ponderado de cada um. */
export async function listProjects(
  sb: Sb,
  opts: { status?: ProjectStatus[] } = {},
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

  const rows = must(
    await sb
      .from("tasks")
      .select(TASK_COLUMNS)
      .in(
        "project_id",
        projects.map((p) => p.id),
      ),
  );
  const byProject = new Map<string, DomainTask[]>();
  for (const row of rows) {
    const task = toDomainTask(row);
    const list = byProject.get(task.projectId!) ?? [];
    list.push(task);
    byProject.set(task.projectId!, list);
  }

  return projects.map((project) => ({
    ...project,
    progress: projectProgress(byProject.get(project.id) ?? []),
  }));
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
      })
      .select("id")
      .single(),
  );
  return row.id;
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
    await sb.from("projects").delete().eq("id", projectId);
    throw error;
  }
  return projectId;
}
