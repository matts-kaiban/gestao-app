import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it, vi } from "vitest";
import {
  buildExport,
  buildExportZip,
  exportFileName,
  type ExportOptions,
} from "@/lib/data/export";
import type { Sb } from "@/lib/data/mappers";

type Row = Record<string, unknown>;

/** Cliente falso: devolve as linhas por tabela e responde a count/range. */
function fakeSb(tables: Record<string, Row[]>): Sb {
  const from = (table: string) => {
    const rows = tables[table] ?? [];
    const builder: Record<string, unknown> = {};
    let range: [number, number] = [0, rows.length - 1];
    const chain = () => builder;
    builder.select = chain;
    builder.eq = chain;
    builder.order = chain;
    builder.range = (f: number, t: number) => {
      range = [f, t];
      return builder;
    };
    builder.then = (resolve: (v: unknown) => void) =>
      resolve({
        data: rows.slice(range[0], range[1] + 1),
        error: null,
        count: rows.length,
      });
    return builder;
  };
  return {
    from,
    auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) },
    storage: {
      from: () => ({
        createSignedUrl: async (p: string) => ({
          data: { signedUrl: `https://signed.test/${p}` },
          error: null,
        }),
      }),
    },
  } as unknown as Sb;
}

const attachment = (id: string, task: string, name: string, path: string) => ({
  id,
  user_id: "u1",
  task_id: task,
  kind: "file",
  name,
  storage_path_or_url: path,
});

describe("buildExport", () => {
  it("coloca cada arquivo em anexos/<task_id>/<nome> e ignora links", async () => {
    const sb = fakeSb({
      attachments: [
        attachment("a1", "t1", "foto.png", "u1/t1/x-foto.png"),
        attachment("a2", "t1", "foto.png", "u1/t1/y-foto.png"),
        attachment("a3", "t2", "a/b.txt", "u1/t2/z-b.txt"),
        { ...attachment("a4", "t2", "site", "https://x.test"), kind: "link" },
      ],
    });
    const fetchBlob = vi.fn(async (url: string) => new Blob([url]));
    const { json, files } = await buildExport(sb, { fetchBlob });

    expect(files.map((f) => f.path)).toEqual([
      "anexos/t1/foto.png",
      "anexos/t1/a2-foto.png",
      "anexos/t2/a-b.txt",
    ]);
    expect(await files[0]!.blob.text()).toBe("https://signed.test/u1/t1/x-foto.png");
    expect(json.attachments).toHaveLength(4);
    expect(json.exportErrors).toEqual([]);
  });

  it("lista o arquivo que falhou em exportErrors sem abortar", async () => {
    const sb = fakeSb({
      attachments: [
        attachment("a1", "t1", "ok.txt", "u1/t1/ok.txt"),
        attachment("a2", "t1", "ruim.txt", "u1/t1/ruim.txt"),
      ],
    });
    const fetchBlob = async (url: string) => {
      if (url.includes("ruim")) throw new Error("HTTP 404");
      return new Blob(["ok"]);
    };
    const { json, files } = await buildExport(sb, { fetchBlob });
    expect(files.map((f) => f.path)).toEqual(["anexos/t1/ok.txt"]);
    expect(json.exportErrors).toEqual([
      { attachment_id: "a2", name: "ruim.txt", error: "HTTP 404" },
    ]);
  });

  it("relata o progresso e respeita o cancelamento", async () => {
    const sb = fakeSb({
      attachments: [
        attachment("a1", "t1", "1.txt", "u1/t1/1.txt"),
        attachment("a2", "t1", "2.txt", "u1/t1/2.txt"),
        attachment("a3", "t1", "3.txt", "u1/t1/3.txt"),
      ],
    });
    const progress: [number, number][] = [];
    const ok: ExportOptions = {
      fetchBlob: async () => new Blob(["x"]),
      onProgress: (done, total) => progress.push([done, total]),
    };
    await buildExport(sb, ok);
    expect(progress.at(-1)).toEqual([3, 3]);

    const controller = new AbortController();
    const cancelling: ExportOptions = {
      signal: controller.signal,
      fetchBlob: async () => {
        controller.abort();
        return new Blob(["x"]);
      },
      concurrency: 1,
    };
    await expect(buildExport(sb, cancelling)).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("lê todas as páginas de uma tabela", async () => {
    const tasks = Array.from({ length: 2500 }, (_, i) => ({
      id: `t${i}`,
      user_id: "u1",
    }));
    const { json } = await buildExport(fakeSb({ tasks }));
    expect(json.tasks).toHaveLength(2500);
  });
});

describe("buildExportZip", () => {
  it("monta dados.json e anexos/… no zip", async () => {
    const zip = await buildExportZip({
      json: {
        version: 1,
        exportedAt: "2026-11-07T12:00:00.000Z",
        exportErrors: [],
      } as never,
      files: [
        { path: "anexos/t1/a.txt", blob: new Blob(["conteudo"]) },
        { path: "anexos/t2/b.txt", blob: new Blob(["outro"]) },
      ],
    });
    const entries = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(entries).sort()).toEqual([
      "anexos/t1/a.txt",
      "anexos/t2/b.txt",
      "dados.json",
    ]);
    expect(JSON.parse(strFromU8(entries["dados.json"]!))).toMatchObject({
      version: 1,
      exportErrors: [],
    });
    expect(strFromU8(entries["anexos/t1/a.txt"]!)).toBe("conteudo");
  });
});

describe("buildExportZip com falhas", () => {
  it("o dados.json dentro do zip lista o arquivo que falhou", async () => {
    const sb = fakeSb({
      attachments: [
        attachment("a1", "t1", "ok.txt", "u1/t1/ok.txt"),
        attachment("a2", "t1", "ruim.txt", "u1/t1/ruim.txt"),
      ],
    });
    const result = await buildExport(sb, {
      fetchBlob: async (url) => {
        if (url.includes("ruim")) throw new Error("HTTP 404");
        return new Blob(["ok"]);
      },
    });
    const zip = await buildExportZip(result);
    const entries = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(entries).sort()).toEqual([
      "anexos/t1/ok.txt",
      "dados.json",
    ]);
    const json = JSON.parse(strFromU8(entries["dados.json"]!)) as {
      exportErrors: unknown[];
    };
    expect(json.exportErrors).toEqual([
      { attachment_id: "a2", name: "ruim.txt", error: "HTTP 404" },
    ]);
  });
});

describe("exportFileName", () => {
  it("usa a data de São Paulo, não a de UTC", () => {
    // 02:30 UTC de 8/nov ainda é 23:30 de 7/nov em Brasília.
    expect(exportFileName(new Date("2026-11-08T02:30:00Z"))).toBe(
      "gestao-app-2026-11-07.zip",
    );
    expect(exportFileName(new Date("2026-11-08T12:00:00Z"))).toBe(
      "gestao-app-2026-11-08.zip",
    );
  });
});
