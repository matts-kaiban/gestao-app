import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProjectFromStructure } from "@/lib/data/projects";
import type { Sb } from "@/lib/data/mappers";
import {
  endSession,
  expireStaleSessions,
  findSessionWithoutNote,
  getOpenSession,
  listResumeNotes,
  projectNeedsNote,
  startSession,
  touchSession,
} from "@/lib/data/sessions";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe.skipIf(!hasTestEnv)("sessões de trabalho", () => {
  let client: TestClient;
  let projectA: string;
  let projectB: string;

  async function newProject(name: string): Promise<string> {
    return createProjectFromStructure(
      client,
      {
        name,
        stages: [
          {
            name: "Etapa 1",
            tasks: [
              { title: "Primeira", weight: 1 },
              { title: "Segunda", weight: 2 },
            ],
          },
        ],
      },
      "user",
    );
  }

  /** Cada teste começa sem sessão aberta (o índice único vale por usuário). */
  async function closeAll() {
    const { error } = await client
      .from("work_sessions")
      .update({ ended_at: new Date().toISOString() })
      .is("ended_at", null);
    if (error) throw error;
  }

  beforeAll(async () => {
    ({ client } = await createTestUser());
    projectA = await newProject("Projeto A");
    projectB = await newProject("Projeto B");
  });

  afterAll(async () => {
    await deleteTestUsers();
  });

  it("startSession no projeto B fecha a sessão aberta do projeto A e devolve closedPrevious", async () => {
    await closeAll();
    const first = await startSession(client, projectA);
    expect(first.closedPrevious).toBeNull();
    expect(first.session.project_id).toBe(projectA);

    const second = await startSession(client, projectB);
    expect(second.session.project_id).toBe(projectB);
    expect(second.closedPrevious?.id).toBe(first.session.id);
    expect(second.closedPrevious?.ended_at).not.toBeNull();

    const open = await getOpenSession(client);
    expect(open?.id).toBe(second.session.id);
  });

  it("continuar no mesmo projeto reaproveita a sessão aberta, sem pedir nota", async () => {
    await closeAll();
    const first = await startSession(client, projectA);
    const again = await startSession(client, projectA);
    expect(again.session.id).toBe(first.session.id);
    expect(again.closedPrevious).toBeNull();
  });

  it("se outro dispositivo abriu uma sessão no meio, fecha a dele e tenta de novo", async () => {
    await closeAll();
    const other = await startSession(client, projectA);

    // O primeiro select (getOpenSession) não enxerga a sessão do outro
    // dispositivo: o insert esbarra no índice único e a retentativa resolve.
    let blind = true;
    const racing = new Proxy(client, {
      get(target, prop, receiver) {
        if (prop !== "from") return Reflect.get(target, prop, receiver);
        return (table: string) => {
          const builder = target.from(table as "work_sessions");
          if (table !== "work_sessions" || !blind) return builder;
          return {
            select: () => {
              blind = false;
              return {
                is: () => ({
                  limit: async () => ({ data: [], error: null }),
                }),
              };
            },
            insert: builder.insert.bind(builder),
            update: builder.update.bind(builder),
          };
        };
      },
    }) as unknown as Sb;

    const { session, closedPrevious } = await startSession(racing, projectB);
    expect(session.project_id).toBe(projectB);
    expect(closedPrevious?.id).toBe(other.session.id);

    const { count } = await client
      .from("work_sessions")
      .select("id", { count: "exact", head: true })
      .is("ended_at", null);
    expect(count).toBe(1);
  });

  it("touchSession atualiza last_activity_at só da sessão aberta do projeto", async () => {
    await closeAll();
    const { session } = await startSession(
      client,
      projectA,
      new Date(Date.now() - HOUR),
    );
    await touchSession(client, projectB);
    let row = await getOpenSession(client);
    expect(row?.last_activity_at).toBe(session.last_activity_at);

    await touchSession(client, projectA);
    row = await getOpenSession(client);
    expect(Date.parse(row!.last_activity_at)).toBeGreaterThan(
      Date.parse(session.last_activity_at),
    );
  });

  it("touchSession não reanima uma sessão que já passou de 2 h", async () => {
    await closeAll();
    const stale = new Date(Date.now() - 3 * HOUR);
    const { session } = await startSession(client, projectA, stale);
    await touchSession(client, projectA);
    const row = await getOpenSession(client);
    expect(Date.parse(row!.last_activity_at)).toBe(
      Date.parse(session.last_activity_at),
    );
  });

  it("expireStaleSessions fecha sessão com última atividade há 2h01 usando ended_at = last_activity_at", async () => {
    await closeAll();
    const now = new Date();
    const last = new Date(now.getTime() - (2 * HOUR + MINUTE));
    const { session } = await startSession(
      client,
      projectA,
      new Date(last.getTime() - 30 * MINUTE),
    );
    const { error } = await client
      .from("work_sessions")
      .update({ last_activity_at: last.toISOString() })
      .eq("id", session.id);
    if (error) throw error;

    const closed = await expireStaleSessions(client, now);
    expect(closed.map((s) => s.id)).toEqual([session.id]);
    expect(Date.parse(closed[0].ended_at!)).toBe(last.getTime());
    expect(await getOpenSession(client)).toBeNull();
  });

  it("expireStaleSessions deixa aberta a sessão com atividade há 1h59", async () => {
    await closeAll();
    const now = new Date();
    const last = new Date(now.getTime() - (2 * HOUR - MINUTE));
    const { session } = await startSession(client, projectA, last);
    expect(await expireStaleSessions(client, now)).toEqual([]);
    expect((await getOpenSession(client))?.id).toBe(session.id);
  });

  it("projectNeedsNote fica true após expiração sem nota", async () => {
    await closeAll();
    const project = await newProject("Projeto sem nota");
    expect(await projectNeedsNote(client, project)).toBe(false);

    const now = new Date();
    const last = new Date(now.getTime() - (2 * HOUR + MINUTE));
    await startSession(client, project, last);
    await expireStaleSessions(client, now);
    expect(await projectNeedsNote(client, project)).toBe(true);
    const pending = await findSessionWithoutNote(client, project);
    expect(pending?.project_id).toBe(project);

    // Escrever a nota depois resolve.
    await endSession(client, pending!.id, "Parei na segunda tarefa");
    expect(await projectNeedsNote(client, project)).toBe(false);
  });

  it("endSession com nota cria a resume_note com a próxima tarefa; vazia só encerra", async () => {
    await closeAll();
    const project = await newProject("Projeto com nota");
    const { session } = await startSession(client, project);

    await endSession(client, session.id, "   ");
    expect((await listResumeNotes(client, project, 20)).notes).toHaveLength(0);
    expect(await getOpenSession(client)).toBeNull();

    const second = await startSession(client, project);
    await endSession(client, second.session.id, "  Fechei a primeira  ");
    const { notes } = await listResumeNotes(client, project, 20);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({
      text: "Fechei a primeira",
      session_id: second.session.id,
      project_id: project,
    });
    const { data: task } = await client
      .from("tasks")
      .select("title")
      .eq("id", notes[0].next_task_id!)
      .single();
    expect(task?.title).toBe("Primeira");
    expect(await projectNeedsNote(client, project)).toBe(false);
  });

  it("endSession numa sessão já expirada fecha em last_activity_at, não agora", async () => {
    await closeAll();
    const last = new Date(Date.now() - 3 * HOUR);
    const { session } = await startSession(client, projectA, last);
    await endSession(client, session.id);
    const { data } = await client
      .from("work_sessions")
      .select("ended_at")
      .eq("id", session.id)
      .single();
    expect(Date.parse(data!.ended_at!)).toBe(last.getTime());
  });

  it("listResumeNotes: mais nova primeiro, limitada, com hasMore", async () => {
    const project = await newProject("Projeto diário");
    const rows = [1, 2, 3].map((n) => ({
      project_id: project,
      text: `Nota ${n}`,
      created_at: new Date(Date.UTC(2026, 0, n)).toISOString(),
    }));
    const { error } = await client.from("resume_notes").insert(rows);
    if (error) throw error;

    const page = await listResumeNotes(client, project, 2);
    expect(page.notes.map((n) => n.text)).toEqual(["Nota 3", "Nota 2"]);
    expect(page.hasMore).toBe(true);
    const all = await listResumeNotes(client, project, 3);
    expect(all.hasMore).toBe(false);
  });
});
