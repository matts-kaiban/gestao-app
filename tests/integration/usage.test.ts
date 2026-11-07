import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProject } from "@/lib/data/projects";
import { createTask } from "@/lib/data/tasks";
import { aiUsageThisMonth, storageUsedBytes } from "@/lib/data/usage";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

describe.skipIf(!hasTestEnv)("uso dos limites (camada de dados)", () => {
  let sb: TestClient;
  let other: TestClient;
  let taskId: string;
  let otherTaskId: string;

  beforeAll(async () => {
    ({ client: sb } = await createTestUser());
    ({ client: other } = await createTestUser());
    const projectId = await createProject(sb, { name: "Uso" });
    taskId = (await createTask(sb, { title: "Com anexos", projectId })).id;
    const otherProject = await createProject(other, { name: "Outro uso" });
    otherTaskId = (await createTask(other, { title: "Do outro", projectId: otherProject })).id;
  });

  afterAll(deleteTestUsers);

  const attach = (client: TestClient, task: string, size: number | null) =>
    client
      .from("attachments")
      .insert({
        task_id: task,
        kind: size === null ? "link" : "file",
        name: `anexo-${size}`,
        storage_path_or_url: size === null ? "https://example.com" : `x/${size}`,
        size,
      })
      .then(({ error }) => {
        if (error) throw error;
      });

  const suggest = (
    client: TestClient,
    provider: string,
    createdAt?: string,
  ) =>
    client
      .from("ai_suggestions")
      .insert({
        kind: "classify",
        provider,
        model: "m",
        input_json: {},
        output_json: {},
        ...(createdAt ? { created_at: createdAt } : {}),
      })
      .then(({ error }) => {
        if (error) throw error;
      });

  it("storageUsedBytes soma os anexos do usuário (links não contam, outro usuário não entra)", async () => {
    expect(await storageUsedBytes(sb)).toBe(0);

    await attach(sb, taskId, 1000);
    await attach(sb, taskId, 2500);
    await attach(sb, taskId, null);
    await attach(other, otherTaskId, 7_000_000);

    expect(await storageUsedBytes(sb)).toBe(3500);
    expect(await storageUsedBytes(other)).toBe(7_000_000);
  });

  it("aiUsageThisMonth conta por provedor só no mês de Brasília", async () => {
    const now = new Date("2026-11-15T15:00:00Z");
    await suggest(sb, "google", "2026-11-02T12:00:00Z");
    await suggest(sb, "google", "2026-11-10T12:00:00Z");
    await suggest(sb, "groq", "2026-11-01T03:00:00Z"); // 1/11 00:00 em Brasília: conta
    await suggest(sb, "google", "2026-11-01T02:59:00Z"); // 31/10 23:59 em Brasília: não conta
    await suggest(sb, "google", "2026-12-01T03:00:00Z"); // mês seguinte: não conta
    await suggest(other, "google", "2026-11-05T12:00:00Z"); // outro usuário

    expect(await aiUsageThisMonth(sb, now)).toEqual({
      calls: 3,
      byProvider: { google: 2, groq: 1 },
    });
    expect(await aiUsageThisMonth(other, now)).toEqual({
      calls: 1,
      byProvider: { google: 1 },
    });
  });

  it("sem chamadas no mês devolve zero", async () => {
    expect(
      await aiUsageThisMonth(sb, new Date("2027-03-10T12:00:00Z")),
    ).toEqual({ calls: 0, byProvider: {} });
  });
});
