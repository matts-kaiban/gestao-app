import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { taskDetailScope } from "@/lib/data/query-keys";

const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Simula o salvamento: o 1º pedido demora mais que o 2º na rede. */
function saver(log: string[]) {
  return async ({ text, delay }: { text: string; delay: number }) => {
    log.push(`início ${text}`);
    await tick(delay);
    log.push(`fim ${text}`);
    return text;
  };
}

describe("taskDetailScope", () => {
  it("salvamentos da mesma tarefa rodam em fila, na ordem pedida", async () => {
    const client = new QueryClient();
    const log: string[] = [];
    const options = { mutationFn: saver(log), scope: taskDetailScope("t1") };
    const first = new MutationObserver(client, options);
    const second = new MutationObserver(client, options);

    await Promise.all([
      first.mutate({ text: "antigo", delay: 40 }),
      second.mutate({ text: "novo", delay: 1 }),
    ]);

    expect(log).toEqual(["início antigo", "fim antigo", "início novo", "fim novo"]);
  });

  it("tarefas diferentes não esperam uma pela outra", async () => {
    const client = new QueryClient();
    const log: string[] = [];
    const a = new MutationObserver(client, {
      mutationFn: saver(log),
      scope: taskDetailScope("a"),
    });
    const b = new MutationObserver(client, {
      mutationFn: saver(log),
      scope: taskDetailScope("b"),
    });

    await Promise.all([
      a.mutate({ text: "a", delay: 40 }),
      b.mutate({ text: "b", delay: 1 }),
    ]);

    expect(log.indexOf("fim b")).toBeLessThan(log.indexOf("fim a"));
  });

  it("sem escopo, o pedido antigo chegaria por último (o bug)", async () => {
    const client = new QueryClient();
    const log: string[] = [];
    const first = new MutationObserver(client, { mutationFn: saver(log) });
    const second = new MutationObserver(client, { mutationFn: saver(log) });

    await Promise.all([
      first.mutate({ text: "antigo", delay: 40 }),
      second.mutate({ text: "novo", delay: 1 }),
    ]);

    expect(log.at(-1)).toBe("fim antigo");
  });
});
