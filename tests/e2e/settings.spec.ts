import { randomUUID } from "node:crypto";
import { createProject, getProjectBundle } from "@/lib/data/projects";
import { createCategory } from "@/lib/data/categories";
import { expect, test } from "./support/authenticated";

// A primeira visita compila a rota no `next dev`: folga só na espera após navegar.
const NAVIGATION_TIMEOUT = 20_000;

const uid = () => randomUUID().slice(0, 8);

test.describe("Configurações", () => {
  test("criar, renomear, recolorir e excluir categoria", async ({ page }) => {
    const name = `Freela ${uid()}`;
    const renamed = `Cliente ${uid()}`;

    await page.goto("/configuracoes");
    await expect(
      page.getByRole("heading", { name: "Configurações", level: 1 }),
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT });

    // Criar
    await page.getByLabel("Nome da nova categoria").fill(name);
    await page.getByRole("button", { name: "Adicionar categoria" }).click();
    const row = page.getByRole("listitem").filter({ hasText: name });
    await expect(row).toBeVisible();

    // Renomear e trocar a cor
    await row.getByRole("button", { name: `Editar categoria ${name}` }).click();
    const edit = page.getByRole("dialog", { name: "Editar categoria" });
    await edit.getByLabel("Nome", { exact: true }).fill(renamed);
    await edit.getByRole("radio", { name: "Verde" }).click();
    await edit.getByRole("button", { name: "Salvar" }).click();
    await expect(edit).toBeHidden();
    const renamedRow = page.getByRole("listitem").filter({ hasText: renamed });
    await expect(renamedRow).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toHaveCount(0);

    // Persiste ao recarregar (com a cor)
    await page.reload();
    const afterReload = page.getByRole("listitem").filter({ hasText: renamed });
    await expect(afterReload).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    await afterReload
      .getByRole("button", { name: `Editar categoria ${renamed}` })
      .click();
    await expect(
      page
        .getByRole("dialog", { name: "Editar categoria" })
        .getByRole("radio", { name: "Verde" }),
    ).toBeChecked();
    await page.keyboard.press("Escape");

    // Excluir pede confirmação
    await afterReload
      .getByRole("button", { name: `Excluir categoria ${renamed}` })
      .click();
    const confirm = page.getByRole("dialog", { name: "Excluir categoria?" });
    await expect(confirm).toContainText("continuam existindo, sem categoria");
    await confirm.getByRole("button", { name: "Cancelar" }).click();
    await expect(afterReload).toBeVisible();

    await afterReload
      .getByRole("button", { name: `Excluir categoria ${renamed}` })
      .click();
    await confirm.getByRole("button", { name: "Excluir" }).click();
    // Com o diálogo aberto o resto da página fica oculto: espera fechar.
    await expect(confirm).toBeHidden();
    await expect(afterReload).toHaveCount(0);
  });

  test("excluir a categoria mantém o projeto, sem categoria", async ({
    page,
    seedClient,
  }) => {
    const catName = `Categoria ${uid()}`;
    const category = await createCategory(seedClient, {
      name: catName,
      color: "primary",
    });
    const projectId = await createProject(seedClient, {
      name: `Projeto ${uid()}`,
      categoryId: category.id,
    });

    await page.goto("/configuracoes");
    const row = page.getByRole("listitem").filter({ hasText: catName });
    await expect(row).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    await row.getByRole("button", { name: `Excluir categoria ${catName}` }).click();
    const confirm = page.getByRole("dialog", { name: "Excluir categoria?" });
    await confirm.getByRole("button", { name: "Excluir" }).click();
    // Com o diálogo aberto o resto da página fica oculto: espera fechar.
    await expect(confirm).toBeHidden();
    await expect(row).toHaveCount(0);

    const { project } = await getProjectBundle(seedClient, projectId);
    expect(project.category_id).toBeNull();
  });

  test("mostra IA no mês, armazenamento de 1 GB, exportação em breve e a sessão", async ({
    page,
  }) => {
    await page.goto("/configuracoes");
    await expect(
      page.getByRole("heading", { name: "Configurações", level: 1 }),
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT });

    const ai = page.getByRole("region", { name: "IA", exact: true });
    await expect(ai).toContainText("Chamadas neste mês");
    await expect(ai).toContainText("Google pode usar");

    const storage = page.getByRole("region", { name: "Armazenamento" });
    await expect(storage).toContainText("de 1 GB");
    await expect(
      storage.getByRole("progressbar", { name: "Armazenamento usado" }),
    ).toBeVisible();

    const exportSection = page.getByRole("region", { name: "Exportar" });
    await expect(exportSection).toContainText("Disponível em breve");

    const session = page.getByRole("region", { name: "Sessão" });
    await expect(session.getByRole("button", { name: "Sair" })).toBeVisible();
    await expect(session).toContainText("@");
  });
});
