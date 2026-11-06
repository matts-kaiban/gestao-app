import type { Tables } from "@/lib/supabase/database.types";
import { linkLabel, normalizeLinkUrl, safeLinkHref } from "@/lib/domain/links";
import { check, must, type Sb } from "./mappers";

export type AttachmentRow = Tables<"attachments">;

/** Bucket privado do Storage (migração 0005): 10 MB por arquivo. */
export const ATTACHMENTS_BUCKET = "attachments";
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
/** Validade da URL assinada de um arquivo, em segundos. */
export const SIGNED_URL_SECONDS = 60;

const MAX_NAME_LENGTH = 100;

/**
 * Nome seguro para a chave do Storage: sem acentos, só letras, números e `-`,
 * mais a última extensão simples (em minúsculas). Barras e `..` nunca passam,
 * então o arquivo não sai da pasta da tarefa. O nome original fica na linha.
 */
export function sanitizeFileName(name: string): string {
  const ascii = name.normalize("NFKD").replace(/[̀-ͯ]/g, "").trim();
  const dot = ascii.lastIndexOf(".");
  const rawExt = dot > 0 ? ascii.slice(dot + 1) : "";
  const hasExt = /^[A-Za-z0-9]{1,10}$/.test(rawExt);
  const ext = hasExt ? rawExt.toLowerCase() : "";
  const rawStem = hasExt ? ascii.slice(0, dot) : ascii;

  const max = MAX_NAME_LENGTH - (ext ? ext.length + 1 : 0);
  const stem =
    rawStem
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, max)
      .replace(/-+$/, "") || "arquivo";
  return ext ? `${stem}.${ext}` : stem;
}

/** `<user_id>/<task_id>/<uuid>-<nome limpo>`: a política exige o user_id primeiro. */
export function attachmentPath(
  userId: string,
  taskId: string,
  fileName: string,
  uuid: string = crypto.randomUUID(),
): string {
  return `${userId}/${taskId}/${uuid}-${sanitizeFileName(fileName)}`;
}

export async function listAttachments(
  sb: Sb,
  taskId: string,
): Promise<AttachmentRow[]> {
  return must(
    await sb
      .from("attachments")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at")
      .order("id"),
  );
}

/**
 * Envia o arquivo para o bucket privado e grava a linha em `attachments`.
 * Acima de 10 MB lança erro antes de qualquer pedido à rede. Se a linha não
 * puder ser gravada, o arquivo enviado é apagado (nada fica órfão).
 */
export async function uploadAttachment(
  sb: Sb,
  taskId: string,
  file: File,
): Promise<AttachmentRow> {
  if (file.size > MAX_ATTACHMENT_BYTES)
    throw new Error("Arquivo maior que 10 MB");

  const { data: auth, error: authError } = await sb.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Sessão expirada. Entre de novo.");

  const path = attachmentPath(auth.user.id, taskId, file.name);
  const bucket = sb.storage.from(ATTACHMENTS_BUCKET);
  const mime = file.type || null;
  check(
    await bucket.upload(path, file, {
      contentType: mime ?? "application/octet-stream",
      upsert: false,
    }),
  );

  const inserted = await sb
    .from("attachments")
    .insert({
      task_id: taskId,
      kind: "file",
      name: file.name.trim() || "arquivo",
      storage_path_or_url: path,
      size: file.size,
      mime,
    })
    .select("*")
    .single();
  if (inserted.error || !inserted.data) {
    await bucket.remove([path]);
    throw inserted.error ?? new Error("O Supabase não devolveu o anexo");
  }
  return inserted.data;
}

/** Link como anexo: só http(s); sem esquema vira https. Sem nome, usa o domínio. */
export async function addLinkAttachment(
  sb: Sb,
  taskId: string,
  input: { name?: string | null; url: string },
): Promise<AttachmentRow> {
  const url = normalizeLinkUrl(input.url);
  if (!url) throw new Error("Link inválido: use um endereço http ou https.");
  const name = linkLabel({ url, label: input.name ?? null });
  return must(
    await sb
      .from("attachments")
      .insert({ task_id: taskId, kind: "link", name, storage_path_or_url: url })
      .select("*")
      .single(),
  );
}

/**
 * Endereço para abrir o anexo: URL assinada de 60 s para arquivo; o próprio
 * endereço para link, só se for http(s) (senão lança erro).
 */
export async function getAttachmentUrl(
  sb: Sb,
  row: Pick<AttachmentRow, "kind" | "storage_path_or_url">,
): Promise<string> {
  if (row.kind === "link") {
    const href = safeLinkHref(row.storage_path_or_url);
    if (!href) throw new Error("Link inválido");
    return href;
  }
  const { data, error } = await sb.storage
    .from(ATTACHMENTS_BUCKET)
    .createSignedUrl(row.storage_path_or_url, SIGNED_URL_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}

/**
 * Apaga o anexo: primeiro a linha, depois o arquivo no Storage (se houver).
 * Se o Storage falhar, sobra só um arquivo órfão (avisado no console), nunca
 * uma linha apontando para um arquivo que não existe.
 */
export async function removeAttachment(
  sb: Sb,
  row: Pick<AttachmentRow, "id" | "kind" | "storage_path_or_url">,
): Promise<void> {
  check(await sb.from("attachments").delete().eq("id", row.id));
  if (row.kind === "file")
    await removeStorageObjects(sb, [row.storage_path_or_url]);
}

/** Tarefas cujos arquivos anexados serão apagados junto (tarefa, etapa ou projeto). */
export type AttachmentOwner =
  | { taskId: string }
  | { stageId: string }
  | { projectId: string };

const PATH_PAGE_SIZE = 500;
const REMOVE_BATCH_SIZE = 100;

/**
 * Caminhos no Storage dos arquivos anexados às tarefas do dono dado. Lido
 * antes de apagar: a cascata do banco leva as linhas, mas não os arquivos.
 */
export async function listAttachmentFilePaths(
  sb: Sb,
  owner: AttachmentOwner,
): Promise<string[]> {
  const paths: string[] = [];
  for (let from = 0; ; from += PATH_PAGE_SIZE) {
    let query = sb
      .from("attachments")
      .select("storage_path_or_url, tasks!inner(id)")
      .eq("kind", "file");
    if ("taskId" in owner) query = query.eq("task_id", owner.taskId);
    else if ("stageId" in owner)
      query = query.eq("tasks.stage_id", owner.stageId);
    else query = query.eq("tasks.project_id", owner.projectId);
    const rows = must(
      await query.order("id").range(from, from + PATH_PAGE_SIZE - 1),
    ) as unknown as { storage_path_or_url: string }[];
    paths.push(...rows.map((r) => r.storage_path_or_url));
    if (rows.length < PATH_PAGE_SIZE) return paths;
  }
}

/**
 * Apaga arquivos do bucket depois que as linhas já saíram do banco. Falha só
 * vira aviso no console: o que importava (o banco) já deu certo.
 */
export async function removeStorageObjects(
  sb: Sb,
  paths: string[],
): Promise<void> {
  for (let i = 0; i < paths.length; i += REMOVE_BATCH_SIZE) {
    const batch = paths.slice(i, i + REMOVE_BATCH_SIZE);
    try {
      const { error } = await sb.storage.from(ATTACHMENTS_BUCKET).remove(batch);
      if (error) throw error;
    } catch (error) {
      console.warn(
        `[anexos] Não foi possível apagar ${batch.length} arquivo(s) do Storage; ficaram órfãos.`,
        batch,
        error,
      );
    }
  }
}

/**
 * Apaga linhas com cascata para tarefas (`deleteRows`) e, se der certo, os
 * arquivos anexados a elas no Storage.
 */
export async function deleteWithAttachmentFiles(
  sb: Sb,
  owner: AttachmentOwner,
  deleteRows: () => Promise<void>,
): Promise<void> {
  const paths = await listAttachmentFilePaths(sb, owner);
  await deleteRows();
  await removeStorageObjects(sb, paths);
}
