import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createProjectFromStructure, getProjectBundle } from "@/lib/data/projects";
import { listAttachments } from "@/lib/data/attachments";
import { getTaskDetail } from "@/lib/data/tasks";
import { expect, test } from "./support/authenticated";

// A primeira visita compila a rota no `next dev`: folga só na espera após navegar.
const NAVIGATION_TIMEOUT = 20_000;

const uid = () => randomUUID().slice(0, 8);

const sheet = (page: Page) =>
  page.getByRole("dialog", { name: "Detalhe da tarefa" });

test.describe("detalhe da tarefa", () => {
  test("editar descrição e etiqueta persiste após recarregar", async ({
    page,
    seedClient,
  }) => {
    const tagName = `Cliente ${uid()}`;
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: `Detalhe E2E ${uid()}`,
        stages: [
          { name: "Etapa A", tasks: [{ title: "Revisar contrato", weight: 2 }] },
        ],
      },
      "user",
    );
    const taskId = (await getProjectBundle(seedClient, projectId)).tasks[0].id;

    await page.goto(`/projetos/${projectId}`);
    await page
      .getByRole("button", { name: "Abrir detalhes de Revisar contrato" })
      .click({ timeout: NAVIGATION_TIMEOUT });
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).getByLabel("Título")).toHaveValue(
      "Revisar contrato",
    );

    // Descrição em texto formatado (TipTap): negrito pela barra de ferramentas.
    const editor = sheet(page).getByRole("textbox", { name: "Descrição" });
    await editor.click();
    await sheet(page).getByRole("button", { name: "Negrito" }).click();
    await page.keyboard.type("Cláusula 4");
    await sheet(page).getByRole("button", { name: "Negrito" }).click();
    await page.keyboard.type(" precisa de ajuste");

    // Etiqueta nova, com cor da paleta, já aplicada à tarefa.
    await sheet(page).getByRole("button", { name: "Editar etiquetas" }).click();
    await sheet(page).getByLabel("Nome da nova etiqueta").fill(tagName);
    await sheet(page).getByRole("radio", { name: "Terciária" }).click();
    await sheet(page).getByRole("button", { name: "Criar etiqueta" }).click();
    await expect(
      sheet(page).getByRole("button", { name: tagName, pressed: true }),
    ).toBeVisible();

    await expect
      .poll(async () => {
        const d = await getTaskDetail(seedClient, taskId);
        return { text: d.descriptionText, tags: d.tagIds.length };
      })
      .toEqual({ text: "Cláusula 4 precisa de ajuste", tags: 1 });

    await page.reload();
    await page
      .getByRole("button", { name: "Abrir detalhes de Revisar contrato" })
      .click({ timeout: NAVIGATION_TIMEOUT });
    await expect(editor).toContainText("Cláusula 4 precisa de ajuste");
    await expect(editor.locator("strong")).toHaveText("Cláusula 4");
    await expect(sheet(page).getByText(tagName)).toBeVisible();

    await sheet(page).getByRole("button", { name: "Fechar" }).click();
    await expect(sheet(page)).toHaveCount(0);
  });

  test("fechar com Esc logo depois de digitar não perde título nem descrição", async ({
    page,
    seedClient,
  }) => {
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: `Detalhe Esc ${uid()}`,
        stages: [
          { name: "Etapa A", tasks: [{ title: "Título antigo", weight: 1 }] },
        ],
      },
      "user",
    );
    const taskId = (await getProjectBundle(seedClient, projectId)).tasks[0].id;
    const openTask = (title: string) =>
      page
        .getByRole("button", { name: `Abrir detalhes de ${title}` })
        .click({ timeout: NAVIGATION_TIMEOUT });

    await page.goto(`/projetos/${projectId}`);

    // Título: digita e fecha com Esc sem sair do campo.
    await openTask("Título antigo");
    await sheet(page).getByLabel("Título").fill("Título novo");
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect
      .poll(async () => (await getTaskDetail(seedClient, taskId)).title)
      .toBe("Título novo");
    await openTask("Título novo");
    await expect(sheet(page).getByLabel("Título")).toHaveValue("Título novo");

    // Descrição: digita e fecha na hora, antes do debounce.
    await sheet(page).getByRole("textbox", { name: "Descrição" }).click();
    await page.keyboard.type("Escrito e fechado na hora");
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect
      .poll(
        async () => (await getTaskDetail(seedClient, taskId)).descriptionText,
      )
      .toBe("Escrito e fechado na hora");

    await page.reload();
    await openTask("Título novo");
    await expect(
      sheet(page).getByRole("textbox", { name: "Descrição" }),
    ).toHaveText("Escrito e fechado na hora");
  });

  test("abre pelo card do kanban, muda status e anexa um link", async ({
    page,
    seedClient,
  }) => {
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: `Detalhe Kanban ${uid()}`,
        stages: [
          { name: "Etapa A", tasks: [{ title: "Mandar proposta", weight: 1 }] },
        ],
      },
      "user",
    );
    const taskId = (await getProjectBundle(seedClient, projectId)).tasks[0].id;

    await page.goto(`/projetos/${projectId}?view=kanban`);
    await page
      .getByRole("region", { name: "A fazer" })
      .getByRole("button", { name: "Mandar proposta", exact: true })
      .click({ timeout: NAVIGATION_TIMEOUT });
    await expect(sheet(page)).toBeVisible();

    await sheet(page).getByRole("button", { name: "Fazendo" }).click();
    await expect(
      sheet(page).getByRole("button", { name: "Fazendo" }),
    ).toHaveAttribute("aria-pressed", "true");

    await sheet(page).getByRole("button", { name: "Adicionar link" }).click();
    await sheet(page).getByLabel("Endereço do link").fill("figma.com/proposta");
    await sheet(page).getByLabel("Nome do link (opcional)").fill("Figma");
    await sheet(page).getByRole("button", { name: "Salvar link" }).click();
    const link = sheet(page).getByRole("link", { name: "Figma" });
    await expect(link).toHaveAttribute("href", "https://figma.com/proposta");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");

    await expect
      .poll(async () => (await listAttachments(seedClient, taskId)).length)
      .toBe(1);
    expect((await getTaskDetail(seedClient, taskId)).status).toBe("doing");

    // Fechado o painel, o quadro já mostra o card na coluna nova.
    await sheet(page).getByRole("button", { name: "Fechar" }).click();
    await expect(
      page
        .getByRole("region", { name: "Fazendo" })
        .getByRole("button", { name: "Mandar proposta", exact: true }),
    ).toBeVisible();
  });

  test("no celular abre como folha inferior", async ({ page, seedClient }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: `Detalhe Celular ${uid()}`,
        stages: [
          {
            name: "Etapa A",
            tasks: [{ title: "Ligar para o cliente", weight: 1 }],
          },
        ],
      },
      "user",
    );

    await page.goto(`/projetos/${projectId}`);
    await page
      .getByRole("button", { name: "Abrir detalhes de Ligar para o cliente" })
      .click({ timeout: NAVIGATION_TIMEOUT });
    await expect(sheet(page)).toBeVisible();
    await expect(page.locator('[data-slot="drawer-popup"]')).toBeVisible();
    const box = (await sheet(page).boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(375);
    expect(box.y + box.height).toBeGreaterThan(700);
  });
});
