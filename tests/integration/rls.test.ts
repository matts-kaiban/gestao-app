import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

describe.skipIf(!hasTestEnv)("RLS", () => {
  let a: { client: TestClient; userId: string };
  let b: { client: TestClient; userId: string };

  beforeAll(async () => {
    a = await createTestUser();
    b = await createTestUser();
  });

  afterAll(async () => {
    await deleteTestUsers();
  });

  it("usuário B não lê nem altera projeto de A", async () => {
    const { data: project, error } = await a.client
      .from("projects")
      .insert({ name: "Projeto secreto de A" })
      .select()
      .single();
    expect(error).toBeNull();
    expect(project!.user_id).toBe(a.userId); // default auth.uid()

    const read = await b.client
      .from("projects")
      .select("*")
      .eq("id", project!.id);
    expect(read.error).toBeNull();
    expect(read.data).toHaveLength(0);

    const updated = await b.client
      .from("projects")
      .update({ name: "invadido" })
      .eq("id", project!.id)
      .select();
    expect(updated.error).toBeNull();
    expect(updated.data).toHaveLength(0);

    const deleted = await b.client
      .from("projects")
      .delete()
      .eq("id", project!.id)
      .select();
    expect(deleted.error).toBeNull();
    expect(deleted.data).toHaveLength(0);

    const still = await a.client
      .from("projects")
      .select("name")
      .eq("id", project!.id)
      .single();
    expect(still.data?.name).toBe("Projeto secreto de A");
  });

  it("usuário B não consegue gravar linha em nome de A", async () => {
    const { error } = await b.client
      .from("categories")
      .insert({ name: "intrusa", user_id: a.userId });
    expect(error?.code).toBe("42501");
  });

  it("B não consegue pendurar linhas no projeto ou na tarefa de A, e A continua gravando", async () => {
    const { data: project, error: pErr } = await a.client
      .from("projects")
      .insert({ name: "Projeto de A" })
      .select()
      .single();
    expect(pErr).toBeNull();
    const { data: task, error: tErr } = await a.client
      .from("tasks")
      .insert({
        project_id: project!.id,
        title: "Beber água",
        recurrence: { type: "daily" },
      })
      .select()
      .single();
    expect(tErr).toBeNull();
    const date = "2026-11-06";

    const bTask = await b.client
      .from("tasks")
      .insert({ project_id: project!.id, title: "intrusa" });
    expect(bTask.error).not.toBeNull();

    const bHidden = await b.client
      .from("today_hidden")
      .insert({ project_id: project!.id, date });
    expect(bHidden.error).not.toBeNull();

    const bCompletion = await b.client
      .from("task_completions")
      .insert({ task_id: task!.id, date });
    expect(bCompletion.error).not.toBeNull();

    // Uma chave inexistente dá o mesmo erro: não há oráculo de existência.
    const bGhost = await b.client
      .from("today_hidden")
      .insert({ project_id: crypto.randomUUID(), date });
    expect(bGhost.error?.code).toBe(bHidden.error?.code);

    // A ainda grava as mesmas chaves (B não as ocupou).
    const aHidden = await a.client
      .from("today_hidden")
      .insert({ project_id: project!.id, date });
    expect(aHidden.error).toBeNull();
    const aCompletion = await a.client
      .from("task_completions")
      .insert({ task_id: task!.id, date });
    expect(aCompletion.error).toBeNull();

    const aTasks = await a.client
      .from("tasks")
      .select("title")
      .eq("project_id", project!.id);
    expect(aTasks.data!.map((t) => t.title)).toEqual(["Beber água"]);
  });

  it("task_events é só leitura para o usuário", async () => {
    const { error } = await b.client.from("task_events").insert({
      task_id: crypto.randomUUID(),
      type: "created",
      user_id: b.userId,
    });
    expect(error?.code).toBe("42501");
  });

  it("anexos: cada usuário só acessa a própria pasta do bucket attachments", async () => {
    const body = new Blob(["olá"], { type: "text/plain" });
    const own = await a.client.storage
      .from("attachments")
      .upload(`${a.userId}/${crypto.randomUUID()}-nota.txt`, body);
    expect(own.error).toBeNull();

    const foreign = await b.client.storage
      .from("attachments")
      .upload(`${a.userId}/${crypto.randomUUID()}-intruso.txt`, body);
    expect(foreign.error).not.toBeNull();

    const download = await b.client.storage
      .from("attachments")
      .download(own.data!.path);
    expect(download.error).not.toBeNull();

    const listed = await b.client.storage.from("attachments").list(a.userId);
    expect(listed.data ?? []).toHaveLength(0);

    const cleanup = await a.client.storage
      .from("attachments")
      .remove([own.data!.path]);
    expect(cleanup.error).toBeNull();
    expect(cleanup.data).toHaveLength(1);
  });
});
