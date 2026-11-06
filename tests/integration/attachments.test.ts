import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  addLinkAttachment,
  getAttachmentUrl,
  listAttachments,
  MAX_ATTACHMENT_BYTES,
  removeAttachment,
  uploadAttachment,
} from "@/lib/data/attachments";
import { createProject, deleteProject } from "@/lib/data/projects";
import { createStage, deleteStage } from "@/lib/data/stages";
import { listTags, setTaskTags, upsertTag } from "@/lib/data/tags";
import {
  createTask,
  deleteTask,
  getTaskDetail,
  updateTask,
} from "@/lib/data/tasks";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

describe.skipIf(!hasTestEnv)("anexos e etiquetas da tarefa", () => {
  let sb: TestClient;
  let userId: string;
  let taskId: string;

  beforeAll(async () => {
    ({ client: sb, userId } = await createTestUser());
    const projectId = await createProject(sb, { name: "Anexos" });
    taskId = (await createTask(sb, { title: "Com anexos", projectId })).id;
  });

  afterAll(async () => {
    if (sb) {
      // O Storage não cai em cascata com o usuário: limpa a pasta dele.
      const { data } = await sb.storage
        .from("attachments")
        .list(`${userId}/${taskId}`);
      if (data?.length)
        await sb.storage
          .from("attachments")
          .remove(data.map((o) => `${userId}/${taskId}/${o.name}`));
    }
    await deleteTestUsers();
  });

  it("upload de 11 MB é rejeitado antes de enviar", async () => {
    const big = new File([new Uint8Array(11 * 1024 * 1024)], "grande.bin", {
      type: "application/octet-stream",
    });
    const storageFrom = vi.spyOn(sb.storage, "from");
    const auth = vi.spyOn(sb.auth, "getUser");
    try {
      await expect(uploadAttachment(sb, taskId, big)).rejects.toThrow(
        "Arquivo maior que 10 MB",
      );
      expect(storageFrom).not.toHaveBeenCalled();
      expect(auth).not.toHaveBeenCalled();
    } finally {
      storageFrom.mockRestore();
      auth.mockRestore();
    }
    expect(await listAttachments(sb, taskId)).toEqual([]);
    expect(MAX_ATTACHMENT_BYTES).toBe(10 * 1024 * 1024);
  });

  it("upload de 1 KB grava em attachments/<user_id>/… e a URL assinada responde 200", async () => {
    const content = "x".repeat(1024);
    const file = new File([content], "Relatório final (v2).txt", {
      type: "text/plain",
    });

    const row = await uploadAttachment(sb, taskId, file);

    expect(row).toMatchObject({
      task_id: taskId,
      user_id: userId,
      kind: "file",
      name: "Relatório final (v2).txt",
      size: 1024,
      mime: "text/plain",
    });
    expect(row.storage_path_or_url).toMatch(
      new RegExp(`^${userId}/${taskId}/${UUID}-Relatorio-final-v2\\.txt$`),
    );
    const { data: objects } = await sb.storage
      .from("attachments")
      .list(`${userId}/${taskId}`);
    expect(objects?.map((o) => `${userId}/${taskId}/${o.name}`)).toContain(
      row.storage_path_or_url,
    );

    const url = await getAttachmentUrl(sb, row);
    expect(url).toMatch(/^https:\/\//);
    const response = await fetch(url);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(content);

    // Remover apaga o objeto e a linha.
    await removeAttachment(sb, row);
    expect(await listAttachments(sb, taskId)).toEqual([]);
    const { data: after } = await sb.storage
      .from("attachments")
      .list(`${userId}/${taskId}`);
    expect(after ?? []).toEqual([]);
  });

  it("link: só http(s), normalizado; javascript: é recusado", async () => {
    await expect(
      addLinkAttachment(sb, taskId, { name: "x", url: "javascript:alert(1)" }),
    ).rejects.toThrow("Link inválido");

    const row = await addLinkAttachment(sb, taskId, {
      name: "  ",
      url: "figma.com/arquivo",
    });
    expect(row).toMatchObject({
      kind: "link",
      name: "figma.com",
      storage_path_or_url: "https://figma.com/arquivo",
      size: null,
    });
    await expect(getAttachmentUrl(sb, row)).resolves.toBe(
      "https://figma.com/arquivo",
    );
    await removeAttachment(sb, row);
    expect(await listAttachments(sb, taskId)).toEqual([]);
  });

  it("etiquetas: cria, troca as da tarefa e o detalhe devolve os ids", async () => {
    const urgente = await upsertTag(sb, { name: " Urgente ", color: "error" });
    const cliente = await upsertTag(sb, { name: "Cliente", color: "tertiary" });
    expect(urgente).toMatchObject({ name: "Urgente", color: "error" });
    await expect(upsertTag(sb, { name: "  ", color: null })).rejects.toThrow(
      "Informe o nome da etiqueta",
    );

    const renamed = await upsertTag(sb, {
      id: cliente.id,
      name: "Cliente X",
      color: "primary",
    });
    expect(renamed).toEqual({ id: cliente.id, name: "Cliente X", color: "primary" });
    expect((await listTags(sb)).map((t) => t.name)).toEqual([
      "Cliente X",
      "Urgente",
    ]);

    await setTaskTags(sb, taskId, [urgente.id, cliente.id]);
    expect((await getTaskDetail(sb, taskId)).tagIds.sort()).toEqual(
      [urgente.id, cliente.id].sort(),
    );

    await setTaskTags(sb, taskId, [cliente.id]);
    expect((await getTaskDetail(sb, taskId)).tagIds).toEqual([cliente.id]);

    await setTaskTags(sb, taskId, []);
    expect((await getTaskDetail(sb, taskId)).tagIds).toEqual([]);
  });

  describe("apagar leva os arquivos do Storage junto", () => {
    const objectsOf = async (tid: string) => {
      const { data, error } = await sb.storage
        .from("attachments")
        .list(`${userId}/${tid}`);
      if (error) throw error;
      return data ?? [];
    };
    const smallFile = () =>
      new File(["y".repeat(1024)], "nota.txt", { type: "text/plain" });

    it("apagar a tarefa com anexo de 1 KB apaga o arquivo do bucket", async () => {
      const projectId = await createProject(sb, { name: "Apagar tarefa" });
      const task = await createTask(sb, { title: "Some", projectId });
      await uploadAttachment(sb, task.id, smallFile());
      await addLinkAttachment(sb, task.id, { url: "https://example.com" });
      expect(await objectsOf(task.id)).toHaveLength(1);

      await deleteTask(sb, task.id);

      expect(await objectsOf(task.id)).toEqual([]);
      expect(await listAttachments(sb, task.id)).toEqual([]);
    });

    it("apagar a etapa ou o projeto também limpa os arquivos das tarefas", async () => {
      const projectId = await createProject(sb, { name: "Apagar projeto" });
      const stage = await createStage(sb, { projectId, name: "Etapa" });
      const inStage = await createTask(sb, {
        title: "Na etapa",
        projectId,
        stageId: stage.id,
      });
      const loose = await createTask(sb, { title: "Sem etapa", projectId });
      await uploadAttachment(sb, inStage.id, smallFile());
      await uploadAttachment(sb, loose.id, smallFile());

      await deleteStage(sb, stage.id);
      expect(await objectsOf(inStage.id)).toEqual([]);
      expect(await objectsOf(loose.id)).toHaveLength(1);

      await deleteProject(sb, projectId);
      expect(await objectsOf(loose.id)).toEqual([]);
    });

    it("falha no Storage depois do banco só avisa; a tarefa sai mesmo assim", async () => {
      const projectId = await createProject(sb, { name: "Storage falha" });
      const task = await createTask(sb, { title: "Órfã", projectId });
      const row = await uploadAttachment(sb, task.id, smallFile());
      const bucket = sb.storage.from("attachments");
      const from = vi
        .spyOn(sb.storage, "from")
        .mockReturnValue({
          ...bucket,
          remove: async () => {
            throw new Error("rede caiu");
          },
        } as unknown as typeof bucket);
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      try {
        await expect(deleteTask(sb, task.id)).resolves.toBeUndefined();
        expect(warn).toHaveBeenCalledOnce();
      } finally {
        from.mockRestore();
        warn.mockRestore();
      }
      const { data } = await sb.from("tasks").select("id").eq("id", task.id);
      expect(data).toEqual([]);
      // Limpa o órfão deixado de propósito.
      await sb.storage.from("attachments").remove([row.storage_path_or_url]);
    });
  });

  it("detalhe traz descrição e 'aguardando alguém'", async () => {
    await updateTask(sb, taskId, {
      descriptionJson: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "Oi" }] }],
      },
      descriptionText: "Oi",
      waitingOn: "cliente",
    });
    const detail = await getTaskDetail(sb, taskId);
    expect(detail).toMatchObject({
      id: taskId,
      title: "Com anexos",
      descriptionText: "Oi",
      waitingOn: "cliente",
    });
    expect(detail.descriptionJson).toMatchObject({ type: "doc" });
  });
});
