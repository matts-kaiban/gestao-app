import type { Tables } from "@/lib/supabase/database.types";
import { check, must, type Sb } from "./mappers";

/** Item da caixa de entrada (a coluna `fts` da busca nunca é lida pelo app). */
export type InboxRow = Omit<Tables<"inbox_items">, "fts">;
export type InboxSource = "text" | "audio" | "whatsapp";
export type InboxStatus = "new" | "processed" | "discarded";
export type InboxSuggestedType = "project" | "task" | "note";
export type InboxResult = { type: "task" | "project"; id: string };

const INBOX_COLUMNS =
  "id, user_id, text, source, status, created_at, processed_at, result_type, result_id, suggested_type";

/** Tira os espaços das pontas; devolve `null` se não sobrou nada. */
export function normalizeCapture(text: string): string | null {
  const trimmed = text.trim();
  return trimmed === "" ? null : trimmed;
}

/** Classificação rápida inicial (ou lida do banco em `suggested_type`). */
export function inferSuggestedType(
  item: Pick<InboxRow, "text" | "suggested_type">,
): InboxSuggestedType {
  if (
    item.suggested_type === "project" ||
    item.suggested_type === "task" ||
    item.suggested_type === "note"
  ) {
    return item.suggested_type;
  }
  const lower = item.text.toLowerCase();
  if (/^(ideia|nota|lembrete)\b/.test(lower)) return "note";
  if (
    item.text.includes("\n") ||
    item.text.length > 72 ||
    /\b(projeto|site|app|sistema|plataforma|curso|redesign|lançamento|freela|portf[oó]lio)\b/.test(
      lower,
    )
  ) {
    return "project";
  }
  return "task";
}

/** Grava uma ideia nova na caixa de entrada (status `new`). */
export async function createInboxItem(
  sb: Sb,
  text: string,
  source: InboxSource = "text",
): Promise<InboxRow> {
  const normalized = normalizeCapture(text);
  if (!normalized) throw new Error("Digite algo antes de salvar.");
  const suggestedType = inferSuggestedType({
    text: normalized,
    suggested_type: null,
  });
  return must(
    await sb
      .from("inbox_items")
      .insert({ text: normalized, source, suggested_type: suggestedType })
      .select(INBOX_COLUMNS)
      .single(),
  );
}

/** Itens com o status pedido, do mais novo para o mais antigo. */
export async function listInbox(sb: Sb, status: "new"): Promise<InboxRow[]> {
  return must(
    await sb
      .from("inbox_items")
      .select(INBOX_COLUMNS)
      .eq("status", status)
      .order("created_at", { ascending: false })
      .order("id"),
  );
}

/** Descarta o item (some da caixa; `restoreInboxItem` desfaz). */
export async function discardInboxItem(sb: Sb, id: string): Promise<void> {
  check(
    await sb.from("inbox_items").update({ status: "discarded" }).eq("id", id),
  );
}

/** Desfaz o descarte: só volta para a caixa o que ainda está descartado. */
export async function restoreInboxItem(sb: Sb, id: string): Promise<void> {
  check(
    await sb
      .from("inbox_items")
      .update({ status: "new" })
      .eq("id", id)
      .eq("status", "discarded"),
  );
}

/** Marca o item como processado, apontando para a tarefa ou o projeto criado. */
export async function markProcessed(
  sb: Sb,
  id: string,
  result: InboxResult,
): Promise<void> {
  check(
    await sb
      .from("inbox_items")
      .update({
        status: "processed",
        processed_at: new Date().toISOString(),
        result_type: result.type,
        result_id: result.id,
      })
      .eq("id", id),
  );
}
