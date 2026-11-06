import { afterEach, describe, expect, it, vi } from "vitest";
import type { Sb } from "@/lib/data/mappers";
import { touchSessionQuietly } from "@/lib/data/sessions";
import { createTask } from "@/lib/data/tasks";

const ROW = {
  id: "11111111-1111-4111-8111-111111111111",
  user_id: "22222222-2222-4222-8222-222222222222",
  project_id: "33333333-3333-4333-8333-333333333333",
  stage_id: null,
  title: "Tarefa",
  description_json: null,
  description_text: null,
  weight: 1,
  status: "todo",
  position: 0,
  due_date: null,
  waiting_on: null,
  recurrence: null,
  origin: "user",
  ai_suggestion_id: null,
  created_at: "2026-11-06T12:00:00Z",
  completed_at: null,
};

/** Cliente falso: a tarefa é gravada, mas qualquer acesso às sessões explode. */
function fakeClient(sessionError: () => unknown): Sb {
  return {
    from(table: string) {
      if (table === "tasks")
        return {
          insert: (values: { project_id: string | null }) => ({
            select: () => ({
              single: async () => ({
                data: { ...ROW, project_id: values.project_id },
                error: null,
              }),
            }),
          }),
        };
      return sessionError();
    },
  } as unknown as Sb;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("registro de atividade na sessão", () => {
  it("se touchSession lançar, a criação da tarefa continua funcionando", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const sb = fakeClient(() => {
      throw new Error("rede caiu");
    });

    const task = await createTask(sb, {
      title: "Tarefa",
      projectId: ROW.project_id,
      position: 0,
    });
    expect(task.id).toBe(ROW.id);

    // O registro roda solto: dá uma volta no laço de eventos e só então loga.
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(String(warn.mock.calls[0][0])).toContain("[sessão]");
  });

  it("se a atualização da sessão devolver erro, só loga", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const sb = {
      from: () => ({
        update: () => ({
          eq: () => ({
            is: () => ({
              gt: async () => ({ error: new Error("RLS") }),
            }),
          }),
        }),
      }),
    } as unknown as Sb;

    expect(() => touchSessionQuietly(sb, ROW.project_id)).not.toThrow();
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
  });

  it("tarefa avulsa (sem projeto) não toca em sessão nenhuma", async () => {
    const sessionAccess = vi.fn();
    const sb = fakeClient(() => sessionAccess());
    await createTask(sb, { title: "Avulsa", position: 0 });
    expect(sessionAccess).not.toHaveBeenCalled();
  });
});
