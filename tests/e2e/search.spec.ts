import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createProject } from "@/lib/data/projects";
import { createTask } from "@/lib/data/tasks";
import { createInboxItem } from "@/lib/data/inbox";
import { expect, test } from "./support/authenticated";

// A primeira visita compila a rota no `next dev`: folga só na espera após navegar.
const NAVIGATION_TIMEOUT = 20_000;

const uid = () => randomUUID().slice(0, 8);

/** Ctrl+K; repete até o atalho existir (o app pode ainda estar hidratando). */
async function openSearch(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Buscar" });
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(dialog).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  return dialog;
}

test.describe("busca (Ctrl+K)", () => {
  test('Ctrl+K "referencia" encontra a tarefa "Buscar referências" e Enter abre o detalhe', async ({
    page,
    seedClient,
  }) => {
    const title = `Buscar referências ${uid()}`;
    const projectId = await createProject(seedClient, {
      name: `Busca E2E ${uid()}`,
    });
    await createTask(seedClient, { title, projectId });

    await page.goto("/hoje");
    await expect(
      page.getByRole("heading", { name: "Hoje", level: 1 }),
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT });

    const dialog = await openSearch(page);
    const input = dialog.getByRole("combobox", { name: "Buscar" });
    await expect(input).toBeFocused();

    // Sem texto não mostra nada; com 1 letra também não.
    await expect(dialog.getByRole("option")).toHaveCount(0);
    await input.fill("r");
    await expect(dialog.getByRole("option")).toHaveCount(0);
    await expect(dialog.getByText("Nada encontrado")).toHaveCount(0);

    await input.fill("referencia");
    const option = dialog.getByRole("option", { name: new RegExp(title) });
    await expect(option).toBeVisible();
    await expect(dialog.getByText("Tarefas", { exact: true })).toBeVisible();

    await page.keyboard.press("Enter");
    const sheet = page.getByRole("dialog", { name: "Detalhe da tarefa" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByLabel("Título")).toHaveValue(title);
  });

  test("sem resultado mostra 'Nada encontrado'; Esc fecha", async ({ page }) => {
    await page.goto("/hoje");
    await expect(
      page.getByRole("heading", { name: "Hoje", level: 1 }),
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT });

    // Pelo botão da lupa (no celular não há teclado); repete até hidratar.
    const dialog = page.getByRole("dialog", { name: "Buscar" });
    await expect(async () => {
      await page
        .getByRole("button", { name: "Buscar" })
        .click({ timeout: 1_000 });
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await dialog.getByRole("combobox", { name: "Buscar" }).fill("zzqxwvk");
    await expect(dialog.getByText("Nada encontrado")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("projeto vai para a central e ideia da caixa vai para o processamento (setas + Enter)", async ({
    page,
    seedClient,
  }) => {
    const word = `quimera${uid()}`;
    const projectId = await createProject(seedClient, {
      name: `Projeto ${word}`,
    });
    const item = await createInboxItem(seedClient, `Ideia sobre ${word}`);

    await page.goto("/hoje");
    await expect(
      page.getByRole("heading", { name: "Hoje", level: 1 }),
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    const dialog = await openSearch(page);
    await dialog.getByRole("combobox", { name: "Buscar" }).fill(word);
    await expect(dialog.getByText("Projetos", { exact: true })).toBeVisible();
    await expect(
      dialog.getByText("Ideias na caixa", { exact: true }),
    ).toBeVisible();
    const options = dialog.getByRole("option");
    await expect(options).toHaveCount(2);

    // Projeto vem primeiro; ArrowDown vai para a ideia.
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/caixa\\?processar=${item.id}`));

    await expect(dialog).toBeHidden();
    await openSearch(page);
    await dialog.getByRole("combobox", { name: "Buscar" }).fill(word);
    await expect(options).toHaveCount(2);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/projetos/${projectId}$`));
  });
});
