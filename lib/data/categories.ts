import { check, must, type CategoryRow, type Sb } from "./mappers";

export type CategoryInput = { name: string; color?: string | null };

export async function listCategories(sb: Sb): Promise<CategoryRow[]> {
  return must(await sb.from("categories").select("*").order("name"));
}

export async function createCategory(
  sb: Sb,
  input: CategoryInput,
): Promise<CategoryRow> {
  return must(
    await sb
      .from("categories")
      .insert({ name: input.name, color: input.color ?? null })
      .select()
      .single(),
  );
}

export async function updateCategory(
  sb: Sb,
  id: string,
  patch: Partial<CategoryInput>,
): Promise<CategoryRow> {
  return must(
    await sb.from("categories").update(patch).eq("id", id).select().single(),
  );
}

/** Apaga a categoria; projetos e modelos dela ficam sem categoria. */
export async function deleteCategory(sb: Sb, id: string): Promise<void> {
  check(await sb.from("categories").delete().eq("id", id));
}
