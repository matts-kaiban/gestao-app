import { z } from "zod";
import {
  buildClassifyPrompt,
  sanitizeClassifyResult,
} from "@/lib/ai/prompts/classify";
import {
  AI_UNAVAILABLE_MESSAGE,
  AiUnavailableError,
  generateStructured,
} from "@/lib/ai/provider";
import { classifySchema } from "@/lib/ai/schemas";
import { recordSuggestion } from "@/lib/data/ai-suggestions";
import { listCategories } from "@/lib/data/categories";
import { must } from "@/lib/data/mappers";
import { requireUser } from "@/lib/supabase/server";

// Sem `runtime`/`dynamic`: com Cache Components (next.config.ts) essas opções não
// são aceitas. O runtime padrão já é Node.js e um POST nunca é cacheado.
// `maxDuration` é aceito: a IA tem no máximo AI_TOTAL_BUDGET_MS (50 s) somando
// Gemini e Groq; 60 s deixam folga para o Supabase. Precisa ser número literal.
export const maxDuration = 60;

const bodySchema = z.object({ inboxItemId: z.uuid() });

function jsonError(error: string, status: number): Response {
  return Response.json({ error }, { status });
}

/**
 * POST /api/ai/classify — `{inboxItemId}` → `{suggestionId, result}`.
 * Só sugere (IA10): grava a sugestão em `ai_suggestions` e o item continua `new`.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const { supabase } = await requireUser();

    const body: unknown = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) return jsonError("Requisição inválida.", 400);
    const { inboxItemId } = parsed.data;

    const { data: item, error } = await supabase
      .from("inbox_items")
      .select("id, text, status")
      .eq("id", inboxItemId)
      .maybeSingle();
    if (error) throw error;
    if (!item || item.status !== "new")
      return jsonError("Item não encontrado na caixa de entrada.", 404);

    const [projects, categories] = await Promise.all([
      supabase
        .from("projects")
        .select("id, name, status, ai_disabled")
        .eq("status", "active")
        .eq("ai_disabled", false)
        .order("name")
        .then(must),
      listCategories(supabase),
    ]);

    const built = buildClassifyPrompt({
      text: item.text,
      projects,
      categories,
    });
    const generated = await generateStructured({
      route: "classify",
      schema: classifySchema,
      system: built.system,
      prompt: built.prompt,
    });
    const result = sanitizeClassifyResult(generated.data, built.context);

    const suggestionId = await recordSuggestion(supabase, {
      kind: "classify",
      provider: generated.provider,
      model: generated.model,
      input: built.context,
      output: result,
      usage: generated.usage,
      inboxItemId: item.id,
    });

    await supabase
      .from("inbox_items")
      .update({ suggested_type: result.kind })
      .eq("id", item.id);

    return Response.json({ suggestionId, result });
  } catch (e) {
    if (e instanceof Response) return e;
    if (e instanceof AiUnavailableError) {
      // Só provedor, modelo, motivo e status: distingue chave/modelo errado de
      // limite atingido, sem o texto do usuário nem chaves.
      console.warn(`[ia] classify indisponível: ${e.summary}`);
      return jsonError(AI_UNAVAILABLE_MESSAGE, 503);
    }
    console.error("[ia] classify falhou", e);
    return jsonError(
      "Não foi possível processar o item agora. Tente de novo.",
      500,
    );
  }
}
