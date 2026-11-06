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
