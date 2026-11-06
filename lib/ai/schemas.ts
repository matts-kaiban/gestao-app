import { z } from "zod";

/** Rotas de IA; cada uma tem uma fixture em `tests/fixtures/ai/<rota>.json`. */
export const AI_ROUTES = [
  "classify",
  "breakdown",
  "regenerate",
  "split-task",
  "stage-tasks",
  "resume-note",
] as const;
export type AiRoute = (typeof AI_ROUTES)[number];

/** Peso de tarefa: leve = 1, média = 2, pesada = 3. */
const weight = z
  .literal([1, 2, 3])
  .describe("Peso da tarefa: 1 = leve, 2 = média, 3 = pesada");

/**
 * Campo opcional que tolera `null`: modelos menores costumam mandar `null` em
 * vez de omitir o campo. O resultado nunca carrega `null`, só ausente.
 */
function optional<T extends z.ZodType<string>>(schema: T) {
  return schema
    .nullish()
    .transform((value) => value ?? undefined)
    .optional();
}

const taskSchema = z.object({
  title: z.string().trim().min(1).describe("Tarefa pequena e acionável"),
  weight,
});

/** IA1–IA3: tarefa simples ou projeto complexo, com até 3 perguntas. */
export const classifySchema = z.object({
  kind: z
    .enum(["task", "project"])
    .describe("task = tarefa simples; project = projeto complexo"),
  title: z.string().trim().min(1).describe("Título limpo e curto"),
  weight,
  projectId: optional(z.string()).describe(
    "id de um projeto ativo da lista, se a tarefa pertencer a ele",
  ),
  categoryId: optional(z.string()).describe("id de uma categoria da lista"),
  questions: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        text: z.string().trim().min(1),
        options: z.array(z.string()),
      }),
    )
    .describe("No máximo 3 perguntas de um clique; [] se não houver"),
});

/** IA4/IA5: etapas em ordem, cada uma com tarefas pesadas e semanas. */
export const breakdownSchema = z.object({
  name: z.string().trim().min(1),
  categoryId: optional(z.string()),
  deadline: optional(
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("Prazo no formato YYYY-MM-DD"),
  ),
  stages: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        estWeeks: z.number().positive().describe("Duração estimada em semanas"),
        tasks: z.array(taskSchema).min(1),
      }),
    )
    .min(1),
});

/** IA9: quebrar uma tarefa ou sugerir tarefas para uma etapa. */
export const taskListSchema = z.object({
  tasks: z.array(taskSchema).min(1),
});

/** P6: nota de retomada sugerida. */
export const resumeNoteSchema = z.object({
  text: z.string().trim().min(1),
});

export type ClassifyResult = z.infer<typeof classifySchema>;
export type BreakdownResult = z.infer<typeof breakdownSchema>;
export type TaskListResult = z.infer<typeof taskListSchema>;
export type ResumeNoteResult = z.infer<typeof resumeNoteSchema>;

/** Esquema de saída de cada rota (usado também para validar as fixtures). */
export const routeSchemas = {
  classify: classifySchema,
  breakdown: breakdownSchema,
  regenerate: breakdownSchema,
  "split-task": taskListSchema,
  "stage-tasks": taskListSchema,
  "resume-note": resumeNoteSchema,
} satisfies Record<AiRoute, z.ZodType>;
