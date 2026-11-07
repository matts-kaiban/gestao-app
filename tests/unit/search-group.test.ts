import { describe, expect, it, vi } from "vitest";
import type { Sb } from "@/lib/data/mappers";
import { groupResults, searchAll, type SearchResult } from "@/lib/data/search";

const r = (kind: SearchResult["kind"], id: string): SearchResult => ({
  kind,
  id,
  title: id,
});

describe("groupResults", () => {
  it("agrupa em projetos, tarefas e ideias, mantendo a ordem dentro do grupo", () => {
    const groups = groupResults([
      r("inbox", "i1"),
      r("task", "t1"),
      r("project", "p1"),
      r("task", "t2"),
    ]);
    expect(groups.map((g) => g.kind)).toEqual(["project", "task", "inbox"]);
    expect(groups[1].items.map((i) => i.id)).toEqual(["t1", "t2"]);
  });

  it("não devolve grupos vazios", () => {
    expect(groupResults([r("task", "t1")]).map((g) => g.kind)).toEqual(["task"]);
    expect(groupResults([])).toEqual([]);
  });
});

describe("searchAll", () => {
  it("texto com menos de 2 letras não consulta o banco", async () => {
    const rpc = vi.fn();
    const sb = { rpc } as unknown as Sb;
    expect(await searchAll(sb, "  a ")).toEqual([]);
    expect(await searchAll(sb, "")).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("manda o texto aparado para search_all", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ kind: "task", id: "t1", title: "Buscar", rank: 1 }],
      error: null,
    });
    const sb = { rpc } as unknown as Sb;
    expect(await searchAll(sb, " referencia ")).toEqual([
      { kind: "task", id: "t1", title: "Buscar" },
    ]);
    expect(rpc).toHaveBeenCalledWith("search_all", { q: "referencia" });
  });
});
