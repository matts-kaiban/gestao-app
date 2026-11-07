import { z } from "zod";
import { must, type Sb } from "@/lib/data/mappers";
import type { StructureInput } from "@/lib/data/projects";
import { diffStructures, normalizeTitle, type EditSummary } from "./edits";
import { breakdownSchema } from "./schemas";

/** Estrutura de um projeto anterior mostrada à IA como exemplo (IA7). */
export type LearningReference = {
  name: string;
  stages: { name: string; tasks: { title: string; weight: number }[] }[];
};

export type LearningContext = {
  references: LearningReference[];
  habits: string[];
  template?: StructureInput;
};

/** Regra global: no máximo 3 projetos de referência. */
export const MAX_REFERENCES = 3;
/** Um padrão de edição vira hábito quando aparece em 2 ou mais projetos. */
export const HABIT_MIN_PROJECTS = 2;

// Limites de leitura: o contexto fica pequeno e as consultas, baratas.
const CANDIDATES = 8;
const MAX_TASKS_PER_STAGE = 12;
const MAX_TASK_ROWS = 600;
const SUGGESTION_ROWS = 30;
const EVENT_ROWS = 300;
const MAX_HABITS = 8;

const weight = z.literal([1, 2, 3]);

/** Estrutura gravada em `final_json` ou `templates.structure_json`. */
const storedStructureSchema = z.object({
  name: z.string().optional(),
  categoryId: z.string().nullish(),
  deadline: z.string().nullish(),
  stages: z.array(
    z.object({
      name: z.string(),
      estWeeks: z.number().nullish(),
      tasks: z.array(z.object({ title: z.string(), weight })),
    }),
  ),
});

/**
 * Até 3 projetos anteriores com a estrutura deles: primeiro os da mesma
 * categoria, depois os parecidos pela busca textual (`similar_projects`).
 * Projetos `ai_disabled` nunca entram (TRD 5.4); projetos sem etapas, também não.
 */
async function pickReferences(
  sb: Sb,
  categoryId: string | undefined,
  ideaText: string,
): Promise<LearningReference[]> {
  const candidates = new Map<string, string>();

  if (categoryId) {
    const sameCategory = must(
      await sb
        .from("projects")
        .select("id, name")
        .eq("category_id", categoryId)
        .eq("ai_disabled", false)
        .order("updated_at", { ascending: false })
        .limit(CANDIDATES),
    );
    for (const p of sameCategory) candidates.set(p.id, p.name);
  }

  const similar = must(
    await sb
      .rpc("similar_projects", {
        q: ideaText,
        // A função aceita null (sem categoria); o tipo gerado diz só string.
        category: (categoryId ?? null) as string,
        lim: CANDIDATES,
      })
      .select("id, name, ai_disabled"),
  );
  for (const p of similar)
    if (!p.ai_disabled && !candidates.has(p.id)) candidates.set(p.id, p.name);

  const ids = [...candidates.keys()].slice(0, CANDIDATES);
  if (ids.length === 0) return [];

  const [stages, tasks] = await Promise.all([
    sb
      .from("stages")
      .select("id, project_id, name, position")
      .in("project_id", ids)
      .order("position")
      .then(must),
    sb
      .from("tasks")
      .select("stage_id, title, weight, position")
      .in("project_id", ids)
      .not("stage_id", "is", null)
      .is("recurrence", null)
      .order("position")
      .limit(MAX_TASK_ROWS)
      .then(must),
  ]);

  const references: LearningReference[] = [];
  for (const id of ids) {
    const projectStages = stages
      .filter((s) => s.project_id === id)
      .map((s) => ({
        name: s.name,
        tasks: tasks
          .filter((t) => t.stage_id === s.id)
          .slice(0, MAX_TASKS_PER_STAGE)
          .map((t) => ({ title: t.title, weight: t.weight })),
      }));
    if (projectStages.length === 0) continue;
    references.push({ name: candidates.get(id)!, stages: projectStages });
    if (references.length === MAX_REFERENCES) break;
  }
  return references;
}

/** Contagem de um padrão: título mostrado e os projetos onde apareceu. */
type Tally = Map<string, { label: string; projects: Set<string> }>;

function count(tally: Tally, key: string, label: string, projectId: string) {
  const entry = tally.get(key) ?? { label, projects: new Set<string>() };
  entry.projects.add(projectId);
  tally.set(key, entry);
}

function titleOf(json: unknown): string | null {
  if (typeof json !== "object" || json === null) return null;
  const title = (json as Record<string, unknown>).title;
  return typeof title === "string" && title.trim() ? title.trim() : null;
}

/**
 * Edições que se repetem em 2 ou mais projetos, em frases curtas. Fontes:
 * - revisão inicial: `diffStructures(output_json, final_json)` das sugestões aceitas;
 * - vida do projeto: tarefas da IA apagadas depois e tarefas criadas pela pessoa
 *   nos projetos que vieram da IA (`task_events`).
 * Só contam projetos que ainda existem e não estão `ai_disabled`.
 */
async function collectHabits(sb: Sb): Promise<string[]> {
  const suggestions = must(
    await sb
      .from("ai_suggestions")
      .select("project_id, output_json, final_json")
      .in("kind", ["breakdown", "regenerate"])
      .not("final_json", "is", null)
      .not("project_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(SUGGESTION_ROWS),
  );
  const aiProjectIds = [
    ...new Set(
      suggestions.flatMap((s) => (s.project_id ? [s.project_id] : [])),
    ),
  ];

  const [deleted, created] = await Promise.all([
    sb
      .from("task_events")
      .select("project_id, from_json")
      .eq("type", "deleted")
      .eq("from_json->>origin", "ai")
      .not("project_id", "is", null)
      .order("at", { ascending: false })
      .limit(EVENT_ROWS)
      .then(must),
    aiProjectIds.length
      ? sb
          .from("task_events")
          .select("project_id, to_json")
          .eq("type", "created")
          .eq("to_json->>origin", "user")
          .in("project_id", aiProjectIds)
          .order("at", { ascending: false })
          .limit(EVENT_ROWS)
          .then(must)
      : Promise.resolve([]),
  ]);

  const mentioned = [
    ...new Set([
      ...aiProjectIds,
      ...deleted.flatMap((e) => (e.project_id ? [e.project_id] : [])),
    ]),
  ];
  if (mentioned.length === 0) return [];
  const allowed = new Set(
    must(
      await sb
        .from("projects")
        .select("id")
        .in("id", mentioned)
        .eq("ai_disabled", false),
    ).map((p) => p.id),
  );

  const removed: Tally = new Map();
  const added: Tally = new Map();
  const renamed: Tally = new Map();

  for (const s of suggestions) {
    if (!s.project_id || !allowed.has(s.project_id)) continue;
    const output = breakdownSchema.safeParse(s.output_json);
    const final = storedStructureSchema.safeParse(s.final_json);
    if (!output.success || !final.success) continue;
    const edits: EditSummary = diffStructures(output.data, {
      ...final.data,
      name: final.data.name ?? output.data.name,
    });
    for (const title of edits.removed)
      count(removed, normalizeTitle(title), title, s.project_id);
    for (const title of edits.added)
      count(added, normalizeTitle(title), title, s.project_id);
    for (const { from, to } of edits.renamed)
      count(
        renamed,
        `${normalizeTitle(from)}\u0000${normalizeTitle(to)}`,
        `costuma trocar '${from}' por '${to}'`,
        s.project_id,
      );
  }
  for (const e of deleted) {
    const title = titleOf(e.from_json);
    if (title && e.project_id && allowed.has(e.project_id))
      count(removed, normalizeTitle(title), title, e.project_id);
  }
  for (const e of created) {
    const title = titleOf(e.to_json);
    if (title && e.project_id && allowed.has(e.project_id))
      count(added, normalizeTitle(title), title, e.project_id);
  }

  const phrases = (tally: Tally, phrase: (label: string) => string) =>
    [...tally.values()]
      .filter((t) => t.projects.size >= HABIT_MIN_PROJECTS)
      .map((t) => ({ text: phrase(t.label), n: t.projects.size }));

  return [
    ...phrases(removed, (label) => `costuma remover '${label}'`),
    ...phrases(added, (label) => `sempre adiciona '${label}'`),
    ...phrases(renamed, (label) => label),
  ]
    .sort((a, b) => b.n - a.n)
    .slice(0, MAX_HABITS)
    .map((h) => h.text);
}

/**
 * Estrutura do modelo escolhido. Modelo salvo de um projeto `ai_disabled` herda
 * a marca e nunca vai para a IA (TRD 5.4): para o contexto, ele não existe.
 */
async function loadTemplate(
  sb: Sb,
  templateId: string,
): Promise<StructureInput | undefined> {
  const { data, error } = await sb
    .from("templates")
    .select("name, structure_json")
    .eq("id", templateId)
    .eq("ai_disabled", false)
    .maybeSingle();
  if (error) throw error;
  if (!data) return undefined;
  const parsed = storedStructureSchema.safeParse(data.structure_json);
  if (!parsed.success) return undefined;
  return { ...parsed.data, name: parsed.data.name ?? data.name };
}

/**
 * Contexto de aprendizado da `breakdown` (TRD 5.3): até 3 projetos de
 * referência, hábitos de edição e, se escolhido, o modelo (IA8).
 */
export async function buildLearningContext(
  sb: Sb,
  input: { categoryId?: string; ideaText: string; templateId?: string },
): Promise<LearningContext> {
  const [references, habits, template] = await Promise.all([
    pickReferences(sb, input.categoryId, input.ideaText),
    collectHabits(sb),
    input.templateId ? loadTemplate(sb, input.templateId) : undefined,
  ]);
  return template ? { references, habits, template } : { references, habits };
}
