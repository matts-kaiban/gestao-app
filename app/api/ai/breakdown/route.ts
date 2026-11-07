import { z } from "zod";
import { buildLearningContext } from "@/lib/ai/context";
import {
  buildBreakdownPrompt,
  MAX_ANSWER_LENGTH,
  sanitizeBreakdownResult,
} from "@/lib/ai/prompts/breakdown";
import { MAX_QUESTIONS } from "@/lib/ai/prompts/classify";
import {
  buildRegeneratePrompt,
  previousBreakdownSchema,
} from "@/lib/ai/prompts/regenerate";
import {
  AI_UNAVAILABLE_MESSAGE,
  AiUnavailableError,
  generateStructured,
} from "@/lib/ai/provider";
import { breakdownSchema } from "@/lib/ai/schemas";
import { recordSuggestion } from "@/lib/data/ai-suggestions";
import { listCategories } from "@/lib/data/categories";
import { todayInSaoPaulo } from "@/lib/domain/dates";
import { requireUser } from "@/lib/supabase/server";

// Sem `runtime`/`dynamic`: com Cache Components (next.config.ts) essas opções não
// são aceitas. O runtime padrão já é Node.js e um POST nunca é cacheado.
// `maxDuration` é aceito: a IA tem no máximo AI_TOTAL_BUDGET_MS (50 s) somando
// Gemini e Groq; 60 s deixam folga para o Supabase. Precisa ser número literal.
export const maxDuration = 60;

const bodySchema = z.object({
  inboxItemId: z.uuid(),
  /** Pergunta → resposta escolhida (ou digitada); no máximo 3. */
  answers: z
    .record(
      z.string().trim().min(1).max(MAX_ANSWER_LENGTH),
      z.string().trim().min(1).max(MAX_ANSWER_LENGTH),
    )
    .refine(
      (answers) => Object.keys(answers).length <= MAX_QUESTIONS,
      `No máximo ${MAX_QUESTIONS} respostas`,
    ),
  categoryId: z.uuid().optional(),
  templateId: z.uuid().optional(),
  /** "Pedir outra versão": a estrutura atual da revisão → rota `regenerate`. */
  previous: previousBreakdownSchema.optional(),
});

function jsonError(error: string, status: number): Response {
  return Response.json({ error }, { status });
}

/**
 * POST /api/ai/breakdown — `{inboxItemId, answers, categoryId?, templateId?,
 * previous?}` → `{suggestionId, result}`. Com `previous` ("Pedir outra
 * versão") usa a rota `regenerate`. Só sugere (IA10): grava a sugestão em
 * `ai_suggestions`; projeto, etapas e tarefas só nascem no "Criar projeto".
 * Modelo sigiloso (`templates.ai_disabled`) é ignorado pelo contexto.
 */
export async function POST(request: Request): Promise<Response> {
  let route: "breakdown" | "regenerate" = "breakdown";
  try {
    const { supabase } = await requireUser();

    const body: unknown = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) return jsonError("Requisição inválida.", 400);
    const { inboxItemId, answers, categoryId, templateId, previous } =
      parsed.data;
    if (previous) route = "regenerate";

    const { data: item, error } = await supabase
      .from("inbox_items")
      .select("id, text, status")
      .eq("id", inboxItemId)
      .maybeSingle();
    if (error) throw error;
    if (!item || item.status !== "new")
      return jsonError("Item não encontrado na caixa de entrada.", 404);

    const [categories, learning] = await Promise.all([
      listCategories(supabase),
      buildLearningContext(supabase, {
        categoryId,
        ideaText: item.text,
        templateId,
      }),
    ]);

    const promptInput = {
      text: item.text,
      answers,
      categories,
      categoryId,
      today: todayInSaoPaulo(new Date()),
      learning,
    };
    const built = previous
      ? buildRegeneratePrompt({ ...promptInput, previous })
      : buildBreakdownPrompt(promptInput);
    const generated = await generateStructured({
      route,
      schema: breakdownSchema,
      system: built.system,
      prompt: built.prompt,
    });
    const result = sanitizeBreakdownResult(generated.data, built.context);

    const suggestionId = await recordSuggestion(supabase, {
      kind: route,
      provider: generated.provider,
      model: generated.model,
      input: built.context,
      output: result,
      usage: generated.usage,
      inboxItemId: item.id,
    });

    return Response.json({ suggestionId, result });
  } catch (e) {
    if (e instanceof Response) return e;
    if (e instanceof AiUnavailableError) {
      // Só provedor, modelo, motivo e status: nunca o texto do usuário.
      console.warn(`[ia] ${route} indisponível: ${e.summary}`);
      return jsonError(AI_UNAVAILABLE_MESSAGE, 503);
    }
    console.error(`[ia] ${route} falhou`, e);
    return jsonError(
      "Não foi possível gerar a quebra agora. Tente de novo.",
      500,
    );
  }
}
