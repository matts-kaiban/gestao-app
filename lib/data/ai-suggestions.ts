import type { AiRoute } from "@/lib/ai/schemas";
import type { Json } from "@/lib/supabase/database.types";
import { must, type Sb } from "./mappers";

/** O `kind` da sugestão é a rota de IA que a gerou. */
export type SuggestionKind = AiRoute;

export type SuggestionInput = {
  kind: SuggestionKind;
  provider: string;
  model: string;
  /** Contexto enviado à IA (sem segredos). */
  input: unknown;
  /** Saída já validada (e limpa) mostrada ao usuário. */
  output: unknown;
  usage: { input: number; output: number };
  projectId?: string | null;
  inboxItemId?: string | null;
};

/** Objetos com campos `undefined` viram JSON puro antes de ir para o jsonb. */
function toJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value ?? null)) as Json;
}

/**
 * Grava uma sugestão da IA em `ai_suggestions` (base do aprendizado e do
 * controle de uso). Nada além disso é criado (IA10). Devolve o id.
 */
export async function recordSuggestion(
  sb: Sb,
  suggestion: SuggestionInput,
): Promise<string> {
  const row = must(
    await sb
      .from("ai_suggestions")
      .insert({
        kind: suggestion.kind,
        provider: suggestion.provider,
        model: suggestion.model,
        input_json: toJson(suggestion.input) ?? {},
        output_json: toJson(suggestion.output) ?? {},
        input_tokens: Math.max(0, Math.round(suggestion.usage.input)),
        output_tokens: Math.max(0, Math.round(suggestion.usage.output)),
        project_id: suggestion.projectId ?? null,
        inbox_item_id: suggestion.inboxItemId ?? null,
      })
      .select("id")
      .single(),
  );
  return row.id;
}
