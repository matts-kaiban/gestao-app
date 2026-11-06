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

// Estes esquemas viram o JSON Schema enviado ao Gemini/Groq (saída estruturada).
// Só usamos palavras-chave aceitas pelo Gemini: type (inclusive ["string","null"]),
// enum, properties, required, additionalProperties, items, minItems, description.
// Regras sem equivalente seguro (texto não vazio, número > 0, data real) ficam em
// `refine`, que é validado aqui no servidor e não aparece no JSON Schema.
// O teste "esquema enviado ao provedor" em tests/unit/ai/provider.test.ts garante isso.

/** Peso de tarefa: leve = 1, média = 2, pesada = 3. */
const weight = z
  .literal([1, 2, 3])
  .describe("Peso da tarefa: 1 = leve, 2 = média, 3 = pesada");

/** Texto obrigatório: sem espaços nas pontas e não vazio. */
function text() {
  return z
    .string()
    .trim()
    .refine((value) => value.length > 0, "Não pode ficar vazio");
}

/** `YYYY-MM-DD` de uma data que existe no calendário. */
function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Campo opcional que tolera `null`: modelos menores costumam mandar `null` em
 * vez de omitir o campo. No JSON Schema vira `type: ["string","null"]` fora do
 * `required`; o resultado nunca carrega `null`, só ausente.
 */
function optional<T extends z.ZodType<string>>(schema: T, description: string) {
  return schema
    .nullish()
    .transform((value) => value ?? undefined)
    .optional()
    .describe(description);
}

const taskSchema = z.object({
  title: text().describe("Tarefa pequena e acionável"),
  weight,
});

/** IA1–IA3: tarefa simples ou projeto complexo, com até 3 perguntas. */
export const classifySchema = z.object({
  kind: z
    .enum(["task", "project"])
    .describe("task = tarefa simples; project = projeto complexo"),
  title: text().describe("Título limpo e curto"),
  weight,
  projectId: optional(
    z.string(),
    "id de um projeto ativo da lista, se a tarefa pertencer a ele",
  ),
  categoryId: optional(z.string(), "id de uma categoria da lista"),
  questions: z
    .array(
      z.object({
        id: text(),
        text: text(),
        options: z.array(z.string()),
      }),
    )
    .describe("No máximo 3 perguntas de um clique; [] se não houver"),
});

/** IA4/IA5: etapas em ordem, cada uma com tarefas pesadas e semanas. */
export const breakdownSchema = z.object({
  name: text(),
  categoryId: optional(z.string(), "id de uma categoria da lista"),
  deadline: optional(
    z.string().refine(isDateOnly, "Data inválida (use YYYY-MM-DD)"),
    "Prazo no formato YYYY-MM-DD, se houver",
  ),
  stages: z
    .array(
      z.object({
        name: text(),
        estWeeks: z
          .number()
          .refine((value) => value > 0, "Precisa ser maior que zero")
          .describe("Duração estimada em semanas (maior que zero)"),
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
  text: text(),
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
