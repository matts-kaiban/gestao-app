import { strToU8, zipSync, type Zippable } from "fflate";
import { todayInSaoPaulo } from "@/lib/domain/dates";
import type { Tables } from "@/lib/supabase/database.types";
import { getAttachmentUrl } from "./attachments";
import type { Sb } from "./mappers";
import { fetchAllPages } from "./paginate";

/**
 * "Exportar tudo": roda no navegador (a Vercel limita a resposta de uma
 * função a ~4,5 MB e os anexos podem somar 1 GB), com o cliente do usuário:
 * a RLS já entrega só as linhas dele, e o filtro por `user_id` reforça isso.
 */

type Row<T extends keyof ExportTables> = ExportTables[T];

// `fts` (tsvector gerado da busca) nunca é exportado.
type ExportTables = {
  categories: Tables<"categories">;
  projects: Omit<Tables<"projects">, "fts">;
  project_links: Tables<"project_links">;
  stages: Tables<"stages">;
  tasks: Omit<Tables<"tasks">, "fts">;
  task_events: Tables<"task_events">;
  task_completions: Tables<"task_completions">;
  tags: Tables<"tags">;
  task_tags: Tables<"task_tags">;
  attachments: Tables<"attachments">;
  inbox_items: Omit<Tables<"inbox_items">, "fts">;
  work_sessions: Tables<"work_sessions">;
  resume_notes: Tables<"resume_notes">;
  next_task_overrides: Tables<"next_task_overrides">;
  today_hidden: Tables<"today_hidden">;
  ai_suggestions: Tables<"ai_suggestions">;
  templates: Tables<"templates">;
  settings: Tables<"settings">;
};

type TableSpec = {
  /** Colunas lidas: tudo, menos `fts` onde ela existe. */
  columns: string;
  /** Ordem estável para a paginação. */
  order: string[];
};

const SPECS: { [T in keyof ExportTables]: TableSpec } = {
  categories: { columns: "*", order: ["id"] },
  projects: {
    columns:
      "id, user_id, name, description, category_id, color, status, deadline, created_at, updated_at, completed_at, ai_disabled",
    order: ["id"],
  },
  project_links: { columns: "*", order: ["id"] },
  stages: { columns: "*", order: ["id"] },
  tasks: {
    columns:
      "id, user_id, project_id, stage_id, title, description_json, description_text, weight, status, position, due_date, waiting_on, recurrence, origin, ai_suggestion_id, created_at, completed_at",
    order: ["id"],
  },
  task_events: { columns: "*", order: ["id"] },
  task_completions: { columns: "*", order: ["id"] },
  tags: { columns: "*", order: ["id"] },
  task_tags: { columns: "*", order: ["task_id", "tag_id"] },
  attachments: { columns: "*", order: ["created_at", "id"] },
  inbox_items: {
    columns:
      "id, user_id, text, source, status, created_at, processed_at, result_type, result_id",
    order: ["id"],
  },
  work_sessions: { columns: "*", order: ["id"] },
  resume_notes: { columns: "*", order: ["id"] },
  next_task_overrides: { columns: "*", order: ["project_id"] },
  today_hidden: { columns: "*", order: ["project_id", "date"] },
  ai_suggestions: { columns: "*", order: ["id"] },
  templates: { columns: "*", order: ["id"] },
  settings: { columns: "*", order: ["key"] },
};

/** As tabelas do TRD §3 exportadas em `dados.json`, uma chave cada. */
export const EXPORT_TABLES = Object.keys(SPECS) as (keyof ExportTables)[];

export type ExportError = {
  attachment_id: string;
  name: string;
  error: string;
};

export type ExportJson = { [T in keyof ExportTables]: Row<T>[] } & {
  version: 1;
  exportedAt: string;
  /** Anexos que não puderam ser baixados (o resto da exportação segue). */
  exportErrors: ExportError[];
};

export type ExportFile = { path: string; blob: Blob };
export type ExportResult = { json: ExportJson; files: ExportFile[] };

export type ExportOptions = {
  /** Chamado a cada arquivo concluído (ou que falhou). */
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
  /** Downloads simultâneos (padrão 3). */
  concurrency?: number;
  /** Baixa o conteúdo de uma URL; padrão: `fetch`. Existe para os testes. */
  fetchBlob?: (url: string, signal?: AbortSignal) => Promise<Blob>;
  now?: Date;
};

const DEFAULT_CONCURRENCY = 3;

type LooseQuery = {
  select: (
    columns: string,
    options: { count: "exact" },
  ) => {
    eq: (column: string, value: string) => LooseOrdered;
  };
};
type LooseOrdered = {
  order: (column: string) => LooseOrdered;
  range: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: unknown[] | null;
    error: unknown;
    count: number | null;
  }>;
};

async function fetchTable<T extends keyof ExportTables>(
  sb: Sb,
  table: T,
  userId: string,
): Promise<Row<T>[]> {
  const spec = SPECS[table];
  return fetchAllPages<Row<T>>(
    (from, to) => {
      let query = (sb.from(table) as unknown as LooseQuery)
        .select(spec.columns, { count: "exact" })
        .eq("user_id", userId);
      for (const column of spec.order) query = query.order(column);
      return query.range(from, to) as PromiseLike<{
        data: Row<T>[] | null;
        error: unknown;
        count: number | null;
      }>;
    },
    // Abaixo do max-rows do PostgREST (1000), como nas outras listas.
  );
}

function abortError(): Error {
  const error = new Error("Exportação cancelada");
  error.name = "AbortError";
  return error;
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  )
    return (error as { message: string }).message;
  return String(error);
}

async function defaultFetchBlob(
  url: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.blob();
}

/** Nome de arquivo seguro para dentro do zip (sem pastas nem caracteres proibidos). */
function safeEntryName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-")
    .trim()
    .replace(/^\.+/, "");
  return cleaned || "arquivo";
}

type FileJob = { row: Row<"attachments">; path: string };

/** `anexos/<task_id>/<nome>`; nome repetido na mesma tarefa ganha o prefixo do id. */
function planFiles(rows: Row<"attachments">[]): FileJob[] {
  const used = new Set<string>();
  const jobs: FileJob[] = [];
  for (const row of rows) {
    if (row.kind !== "file") continue;
    const name = safeEntryName(row.name);
    let path = `anexos/${row.task_id}/${name}`;
    for (let n = 1; used.has(path); n++) {
      const prefix = n === 1 ? row.id.slice(0, 8) : `${row.id}-${n}`;
      path = `anexos/${row.task_id}/${prefix}-${name}`;
    }
    used.add(path);
    jobs.push({ row, path });
  }
  return jobs;
}

/**
 * Lê todas as linhas do usuário (todas as páginas) e baixa os arquivos
 * anexados. Um anexo que falha vai para `exportErrors`; cancelar (`signal`)
 * lança `AbortError`.
 */
export async function buildExport(
  sb: Sb,
  options: ExportOptions = {},
): Promise<ExportResult> {
  const {
    onProgress,
    signal,
    concurrency = DEFAULT_CONCURRENCY,
    fetchBlob = defaultFetchBlob,
    now = new Date(),
  } = options;

  const { data: auth, error: authError } = await sb.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Sessão expirada. Entre de novo.");
  const userId = auth.user.id;

  const tables: Partial<{ [T in keyof ExportTables]: Row<T>[] }> = {};
  for (const table of EXPORT_TABLES) {
    if (signal?.aborted) throw abortError();
    (tables as Record<string, unknown>)[table] = await fetchTable(
      sb,
      table,
      userId,
    );
  }
  const data = tables as { [T in keyof ExportTables]: Row<T>[] };

  const jobs = planFiles(data.attachments);
  const blobs: (Blob | null)[] = jobs.map(() => null);
  const exportErrors: ExportError[] = [];
  let done = 0;
  let next = 0;
  onProgress?.(0, jobs.length);

  async function worker(): Promise<void> {
    while (next < jobs.length) {
      if (signal?.aborted) throw abortError();
      const index = next++;
      const { row } = jobs[index]!;
      try {
        const url = await getAttachmentUrl(sb, row);
        blobs[index] = await fetchBlob(url, signal);
      } catch (error) {
        if (signal?.aborted) throw abortError();
        exportErrors.push({
          attachment_id: row.id,
          name: row.name,
          error: messageOf(error),
        });
      }
      done += 1;
      onProgress?.(done, jobs.length);
    }
  }
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(concurrency, jobs.length)) }, worker),
  );
  if (signal?.aborted) throw abortError();

  const files: ExportFile[] = [];
  jobs.forEach((job, i) => {
    const blob = blobs[i];
    if (blob) files.push({ path: job.path, blob });
  });
  exportErrors.sort((a, b) => a.attachment_id.localeCompare(b.attachment_id));

  return {
    json: { ...data, version: 1, exportedAt: now.toISOString(), exportErrors },
    files,
  };
}

/** `dados.json` + `anexos/…` num zip (arquivos sem recompressão: já vêm comprimidos). */
export async function buildExportZip(result: ExportResult): Promise<Blob> {
  const entries: Zippable = {
    "dados.json": [strToU8(JSON.stringify(result.json, null, 2)), { level: 6 }],
  };
  for (const file of result.files) {
    entries[file.path] = [
      new Uint8Array(await file.blob.arrayBuffer()),
      { level: 0 },
    ];
  }
  const bytes = zipSync(entries);
  return new Blob([bytes as BlobPart], { type: "application/zip" });
}

/** `gestao-app-AAAA-MM-DD.zip`, com a data de São Paulo. */
export function exportFileName(now: Date): string {
  return `gestao-app-${todayInSaoPaulo(now)}.zip`;
}
