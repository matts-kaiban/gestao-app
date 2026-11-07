import { z } from "zod";
import { fetchAllPages } from "./paginate";
import { must, type Sb } from "./mappers";
import { createProjectFromStructure, type StructureInput } from "./projects";

/** Modelo na lista do "Usar modelo" (IA8). */
export type TemplateSummary = {
  id: string;
  name: string;
  categoryId: string | null;
  /** Veio de um projeto "Não enviar para a IA": nunca vai para a IA. */
  aiDisabled: boolean;
  stages: number;
  tasks: number;
  createdAt: string;
};

export type ApplyTemplateOverrides = {
  name: string;
  /** Ausente = a categoria do modelo; null = sem categoria. */
  categoryId?: string | null;
  deadline?: string | null;
};

/** `templates.structure_json`: só etapas e tarefas (sem datas nem status). */
const templateStructureSchema = z.object({
  name: z.string().optional(),
  stages: z.array(
    z.object({
      name: z.string(),
      estWeeks: z.number().nullish(),
      tasks: z.array(
        z.object({ title: z.string(), weight: z.literal([1, 2, 3]) }),
      ),
    }),
  ),
});

type TemplateStructure = z.infer<typeof templateStructureSchema>;

/**
 * Salva o projeto como modelo (IA8): as etapas, na ordem, e as tarefas finitas
 * de cada uma (abertas e concluídas), só com título e peso. Datas, status e
 * recorrentes ficam de fora. Um projeto "Não enviar para a IA" gera um modelo
 * com a mesma marca (TRD 5.4). Devolve o id do modelo.
 */
export async function saveAsTemplate(
  sb: Sb,
  projectId: string,
  name: string,
): Promise<string> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Dê um nome ao modelo.");

  const [project, stages, tasks] = await Promise.all([
    sb
      .from("projects")
      .select("category_id, ai_disabled")
      .eq("id", projectId)
      .single()
      .then(must),
    sb
      .from("stages")
      .select("id, name, est_weeks, position")
      .eq("project_id", projectId)
      .order("position")
      .order("id")
      .then(must),
    fetchAllPages((from, to) =>
      sb
        .from("tasks")
        .select("stage_id, title, weight, position, created_at, id", {
          count: "exact",
        })
        .eq("project_id", projectId)
        .not("stage_id", "is", null)
        .is("recurrence", null)
        .order("position")
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
  ]);

  const structure: TemplateStructure = {
    name: trimmed,
    stages: stages.map((stage) => ({
      name: stage.name,
      estWeeks: stage.est_weeks,
      tasks: tasks
        .filter((t) => t.stage_id === stage.id)
        .map((t) => ({ title: t.title, weight: t.weight as 1 | 2 | 3 })),
    })),
  };

  return must(
    await sb
      .from("templates")
      .insert({
        name: trimmed,
        category_id: project.category_id,
        ai_disabled: project.ai_disabled,
        structure_json: structure,
      })
      .select("id")
      .single(),
  ).id;
}

/** Modelos do usuário, do mais novo ao mais antigo. */
export async function listTemplates(sb: Sb): Promise<TemplateSummary[]> {
  const rows = must(
    await sb
      .from("templates")
      .select("id, name, category_id, ai_disabled, structure_json, created_at")
      .order("created_at", { ascending: false })
      .order("id"),
  );
  return rows.map((row) => {
    const parsed = templateStructureSchema.safeParse(row.structure_json);
    const stages = parsed.success ? parsed.data.stages : [];
    return {
      id: row.id,
      name: row.name,
      categoryId: row.category_id,
      aiDisabled: row.ai_disabled,
      stages: stages.length,
      tasks: stages.reduce((sum, s) => sum + s.tasks.length, 0),
      createdAt: row.created_at,
    };
  });
}

/**
 * Cria um projeto a partir do modelo, sem IA: etapas e tarefas na ordem, todas
 * "A fazer", com `origin = 'template'`. Um modelo sigiloso gera um projeto
 * também fora da IA. Devolve o id do projeto.
 */
export async function applyTemplate(
  sb: Sb,
  templateId: string,
  overrides: ApplyTemplateOverrides,
): Promise<string> {
  const name = overrides.name.trim();
  if (!name) throw new Error("Dê um nome ao projeto.");
  const row = must(
    await sb
      .from("templates")
      .select("category_id, ai_disabled, structure_json")
      .eq("id", templateId)
      .single(),
  );
  const parsed = templateStructureSchema.safeParse(row.structure_json);
  if (!parsed.success) throw new Error("Modelo inválido.");

  const structure: StructureInput = {
    name,
    categoryId:
      overrides.categoryId === undefined
        ? row.category_id
        : overrides.categoryId,
    deadline: overrides.deadline ?? null,
    aiDisabled: row.ai_disabled,
    stages: parsed.data.stages.map((stage) => ({
      name: stage.name,
      estWeeks: stage.estWeeks ?? null,
      tasks: stage.tasks,
    })),
  };
  return createProjectFromStructure(sb, structure, "template");
}
