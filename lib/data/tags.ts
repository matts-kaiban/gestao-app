import { check, must, type Sb } from "./mappers";

/** Etiqueta (P10). `color` é um nome de cor do tema (ver `TAG_COLORS`). */
export type Tag = { id: string; name: string; color: string | null };

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TagInput ={ id?: string; name: string; color: string | null };

/** Todas as etiquetas do usuário, por nome. */
export async function listTags(sb: Sb): Promise<Tag[]> {
  return must(
    await sb.from("tags").select("id, name, color").order("name").order("id"),
  );
}

/** Cria (sem `id`) ou altera nome e cor de uma etiqueta. */
export async function upsertTag(sb: Sb, input: TagInput): Promise<Tag> {
  const name = input.name.trim();
  if (!name) throw new Error("Informe o nome da etiqueta");
  const values = { name, color: input.color };
  const query = input.id
    ? sb.from("tags").update(values).eq("id", input.id)
    : sb.from("tags").insert(values);
  return must(await query.select("id, name, color").single());
}

/**
 * Deixa a tarefa exatamente com estas etiquetas: tira as que saíram e acrescenta
 * as novas (as que ficam não são regravadas).
 */
export async function setTaskTags(
  sb: Sb,
  taskId: string,
  tagIds: string[],
): Promise<void> {
  const ids = [...new Set(tagIds)];
  // Os ids entram no filtro `in (...)` do PostgREST: só UUIDs.
  if (!ids.every((id) => UUID.test(id)))
    throw new Error("Etiqueta inválida");
  let removal = sb.from("task_tags").delete().eq("task_id", taskId);
  if (ids.length) removal = removal.not("tag_id", "in", `(${ids.join(",")})`);
  check(await removal);
  if (!ids.length) return;
  check(
    await sb.from("task_tags").upsert(
      ids.map((tag_id) => ({ task_id: taskId, tag_id })),
      { onConflict: "task_id,tag_id", ignoreDuplicates: true },
    ),
  );
}
