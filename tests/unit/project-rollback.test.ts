import { afterEach, describe, expect, it, vi } from "vitest";
import type { Sb } from "@/lib/data/mappers";
import { createProjectFromStructure } from "@/lib/data/projects";

type Result = { data?: unknown; error?: unknown };

/**
 * Cliente falso: cada `from(tabela)` vira uma cadeia que resolve com o
 * resultado configurado para "tabela.operação" (insert, delete…).
 */
function fakeClient(results: Record<string, Result>): Sb {
  return {
    from(table: string) {
      let op = "select";
      const chain: object = new Proxy(
        {},
        {
          get(_target, prop) {
            if (prop === "then") {
              const r = results[`${table}.${op}`] ?? {};
              return (resolve: (v: unknown) => void) =>
                resolve({ data: r.data ?? null, error: r.error ?? null });
            }
            return () => {
              if (prop === "insert" || prop === "delete") op = prop;
              return chain;
            };
          },
        },
      );
      return chain;
    },
  } as unknown as Sb;
}

const structure = {
  name: "Projeto",
  stages: [{ name: "Etapa", tasks: [{ title: "Tarefa", weight: 1 as const }] }],
};

describe("createProjectFromStructure (rollback)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("relança o erro original e avisa no console quando o rollback falha", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const insertError = { message: "insert da etapa falhou" };
    const sb = fakeClient({
      "projects.insert": { data: { id: "p-orfao" } },
      "stages.insert": { error: insertError },
      "projects.delete": { error: { message: "rede caiu" } },
    });

    await expect(createProjectFromStructure(sb, structure, "ai")).rejects.toBe(
      insertError,
    );
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError.mock.calls[0][0]).toContain("p-orfao");
    expect(consoleError.mock.calls[0][1]).toEqual({ message: "rede caiu" });
  });

  it("rollback que lança exceção também é avisado", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const insertError = { message: "insert da etapa falhou" };
    const thrown = new Error("fetch failed");
    const sb = fakeClient({
      "projects.insert": { data: { id: "p-2" } },
      "stages.insert": { error: insertError },
    });
    const original = sb.from.bind(sb);
    (sb as { from: unknown }).from = (table: string) => {
      const chain = original(table as "projects");
      if (table !== "projects") return chain;
      return new Proxy(chain, {
        get(target, prop, receiver) {
          if (prop === "delete") throw thrown;
          return Reflect.get(target, prop, receiver);
        },
      });
    };

    await expect(createProjectFromStructure(sb, structure, "ai")).rejects.toBe(
      insertError,
    );
    expect(consoleError.mock.calls[0][1]).toBe(thrown);
  });

  it("rollback bem-sucedido não polui o console", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const sb = fakeClient({
      "projects.insert": { data: { id: "p-3" } },
      "stages.insert": { error: { message: "falhou" } },
    });
    await expect(
      createProjectFromStructure(sb, structure, "ai"),
    ).rejects.toEqual({
      message: "falhou",
    });
    expect(consoleError).not.toHaveBeenCalled();
  });
});
