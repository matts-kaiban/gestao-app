import "server-only";
import type { Sb } from "@/lib/data/mappers";

export const AI_DISABLED_MESSAGE =
  "Este projeto está marcado para não ser enviado à IA.";

/**
 * Privacidade (TRD 5.4): lança uma `Response` 403 JSON se o projeto estiver com
 * "Não enviar para a IA" (`ai_disabled`), e 404 se ele não existir para o
 * usuário. Em Route Handlers, capture com `if (e instanceof Response) return e;`.
 */
export async function assertProjectAiAllowed(
  sb: Sb,
  projectId: string,
): Promise<void> {
  const { data, error } = await sb
    .from("projects")
    .select("ai_disabled")
    .eq("id", projectId)
    .maybeSingle();
  if (error) throw error;
  if (!data)
    throw Response.json({ error: "Projeto não encontrado." }, { status: 404 });
  if (data.ai_disabled)
    throw Response.json({ error: AI_DISABLED_MESSAGE }, { status: 403 });
}
