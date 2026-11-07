import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { uploadAttachment } from "@/lib/data/attachments";
import { buildExport, EXPORT_TABLES } from "@/lib/data/export";
import { createProject } from "@/lib/data/projects";
import { createTask, updateTask } from "@/lib/data/tasks";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

describe.skipIf(!hasTestEnv)("exportação de todos os dados", () => {
  let a: TestClient;
  let userA: string;
  let b: TestClient;
  let userB: string;
  let projectA: string;
  let projectB: string;
  let taskA: string;
  let taskB: string;

  beforeAll(async () => {
    ({ client: a, userId: userA } = await createTestUser());
    ({ client: b, userId: userB } = await createTestUser());

    projectA = await createProject(a, { name: "Projeto do A" });
    taskA = (await createTask(a, { title: "Tarefa do A", projectId: projectA }))
      .id;
    await updateTask(a, taskA, { title: "Tarefa do A renomeada" });
    await uploadAttachment(
      a,
      taskA,
      new File(["conteudo do anexo"], "nota.txt", { type: "text/plain" }),
    );

    projectB = await createProject(b, { name: "Projeto do B" });
    taskB = (await createTask(b, { title: "Tarefa do B", projectId: projectB }))
      .id;
  });

  afterAll(async () => {
    if (a) {
      const folder = `${userA}/${taskA}`;
      const { data } = await a.storage.from("attachments").list(folder);
      if (data?.length)
        await a.storage
          .from("attachments")
          .remove(data.map((o) => `${folder}/${o.name}`));
    }
    await deleteTestUsers();
  });

  it("buildExport inclui projetos, tarefas e task_events do usuário e nenhuma linha de outro usuário", async () => {
    const { json, files } = await buildExport(a);

    expect(json.version).toBe(1);
    expect(Number.isNaN(Date.parse(json.exportedAt))).toBe(false);
    for (const table of EXPORT_TABLES) expect(json).toHaveProperty(table);

    expect(json.projects.map((p) => p.id)).toEqual([projectA]);
    expect(json.tasks.map((t) => t.id)).toEqual([taskA]);
    const eventTypes = json.task_events
      .filter((e) => e.task_id === taskA)
      .map((e) => e.type);
    expect(eventTypes).toEqual(
      expect.arrayContaining(["created", "renamed"]),
    );

    // Nada de outro usuário, em nenhuma tabela.
    for (const table of EXPORT_TABLES) {
      const rows = json[table] as { user_id: string }[];
      expect(rows.every((r) => r.user_id === userA)).toBe(true);
    }
    expect(json.projects.some((p) => p.id === projectB)).toBe(false);
    expect(json.tasks.some((t) => t.id === taskB)).toBe(false);
    expect(json.task_events.some((e) => e.task_id === taskB)).toBe(false);

    // A coluna gerada `fts` não sai.
    expect(json.tasks[0]).not.toHaveProperty("fts");
    expect(json.projects[0]).not.toHaveProperty("fts");

    // O anexo vem baixado em anexos/<task_id>/<nome>.
    expect(files.map((f) => f.path)).toEqual([`anexos/${taskA}/nota.txt`]);
    expect(await files[0]!.blob.text()).toBe("conteudo do anexo");
    expect(json.exportErrors).toEqual([]);
  });

  it("o usuário B exporta só o dele", async () => {
    const { json, files } = await buildExport(b);
    expect(json.projects.map((p) => p.id)).toEqual([projectB]);
    expect(json.tasks.map((t) => t.id)).toEqual([taskB]);
    expect(files).toEqual([]);
    expect(userB).not.toBe(userA);
  });
});
