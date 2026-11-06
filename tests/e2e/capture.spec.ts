import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createInboxItem, listInbox } from "@/lib/data/inbox";
import { expect, test } from "./support/authenticated";

// A primeira visita compila a rota no `next dev`: folga só na espera após navegar.
const NAVIGATION_TIMEOUT = 30_000;

const uid = () => randomUUID().slice(0, 8);

const field = (page: Page) => page.getByLabel("Ideia");

test.describe("captura rápida", () => {
  test("Enter salva e o item aparece na caixa", async ({ page }) => {
    const text = `Ideia E2E ${uid()}`;
    await page.goto("/capturar");
    await expect(field(page)).toBeFocused({ timeout: NAVIGATION_TIMEOUT });

    await field(page).fill(text);
    await field(page).press("Enter");
    // A janela não fecha fora do modo app: mostra "Salvo" e limpa o campo.
    await expect(page.getByText("Salvo", { exact: true })).toBeVisible();
    await expect(field(page)).toHaveValue("");

    await page.goto("/caixa");
    await expect(page.getByText(text)).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });
  });

  test("texto só com espaços é rejeitado com uma dica", async ({ page }) => {
    // Conta os envios desta página, não as linhas da caixa: outras specs em
    // paralelo usam o mesmo usuário e criam itens ao mesmo tempo.
    let inserts = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        request.url().includes("/rest/v1/inbox_items")
      )
        inserts++;
    });
    await page.goto("/capturar");
    await field(page).fill("   ");
    await field(page).press("Enter");
    await expect(page.getByText("Digite algo antes de salvar.")).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });
    expect(inserts).toBe(0);
  });

  test("Shift+Enter insere uma quebra de linha e não salva", async ({
    page,
  }) => {
    await page.goto("/capturar");
    await field(page).fill("linha 1");
    await field(page).press("Shift+Enter");
    await field(page).pressSequentially("linha 2");
    await expect(field(page)).toHaveValue("linha 1\nlinha 2");
    await expect(page.getByText("Salvo", { exact: true })).toBeHidden();
  });

  test("Ctrl+Enter salva e abre a caixa para processar", async ({
    page,
    seedClient,
  }) => {
    const text = `Processar E2E ${uid()}`;
    await page.goto("/capturar");
    await field(page).fill(text);
    await field(page).press("Control+Enter");

    await expect(page).toHaveURL(/\/caixa\?processar=[0-9a-f-]{36}$/, {
      timeout: NAVIGATION_TIMEOUT,
    });
    const item = (await listInbox(seedClient, "new")).find(
      (row) => row.text === text,
    );
    expect(item).toBeDefined();
    expect(page.url()).toContain(`processar=${item!.id}`);
    await expect(page.getByText(text)).toBeVisible();
  });

  test("com a rede bloqueada, o texto permanece no campo e no rascunho", async ({
    page,
  }) => {
    const text = `Sem rede ${uid()}`;
    await page.goto("/capturar");
    await expect(field(page)).toBeFocused({ timeout: NAVIGATION_TIMEOUT });

    // Só as chamadas ao Supabase caem; a página continua servida.
    await page.route("**/rest/v1/**", (route) => route.abort("failed"));
    await field(page).fill(text);
    await field(page).press("Enter");

    await expect(page.getByText("Não consegui salvar, tente de novo")).toBeVisible();
    await expect(field(page)).toHaveValue(text);
    const draft = await page.evaluate(() =>
      localStorage.getItem("captura-rascunho"),
    );
    expect(draft).toBe(text);
  });

  test("o rascunho volta ao reabrir e some depois de salvar", async ({
    page,
  }) => {
    const text = `Rascunho ${uid()}`;
    await page.goto("/capturar");
    await expect(field(page)).toBeFocused({ timeout: NAVIGATION_TIMEOUT });
    await page.route("**/rest/v1/**", (route) => route.abort("failed"));
    await field(page).fill(text);
    await field(page).press("Enter");
    await expect(page.getByText("Não consegui salvar, tente de novo")).toBeVisible();

    await page.unroute("**/rest/v1/**");
    await page.reload();
    await expect(field(page)).toHaveValue(text, { timeout: NAVIGATION_TIMEOUT });

    await field(page).press("Enter");
    await expect(page.getByText("Salvo", { exact: true })).toBeVisible();
    await expect(field(page)).toHaveValue("");
    expect(
      await page.evaluate(() => localStorage.getItem("captura-rascunho")),
    ).toBeNull();
  });

  test("texto digitado durante o salvamento não é apagado", async ({ page }) => {
    const first = `Primeira ${uid()}`;
    const more = `${first} e mais um pouco`;
    await page.goto("/capturar");
    await expect(field(page)).toBeFocused({ timeout: NAVIGATION_TIMEOUT });

    // Insert lento: dá tempo de digitar mais antes de a resposta chegar.
    await page.route("**/rest/v1/inbox_items*", async (route) => {
      if (route.request().method() === "POST")
        await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await field(page).fill(first);
    await field(page).press("Enter");
    await field(page).pressSequentially(" e mais um pouco");
    await expect(field(page)).toHaveValue(more);

    await expect(page.getByText("Salvo", { exact: true })).toBeVisible({
      timeout: 10_000,
    });
    await expect(field(page)).toHaveValue(more);
    expect(
      await page.evaluate(() => localStorage.getItem("captura-rascunho")),
    ).toBe(more);
  });

  test("o FAB Capturar abre o diálogo, salva e mostra o aviso", async ({
    page,
  }) => {
    const text = `FAB E2E ${uid()}`;
    await page.goto("/projetos");
    await page.getByRole("button", { name: "Capturar" }).click({
      timeout: NAVIGATION_TIMEOUT,
    });
    const dialog = page.getByRole("dialog", { name: "Capturar ideia" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Ideia")).toBeFocused();

    await dialog.getByLabel("Ideia").fill(text);
    await dialog.getByLabel("Ideia").press("Enter");
    await expect(page.getByText("Ideia salva na caixa de entrada")).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/projetos$/);

    await page.goto("/caixa");
    await expect(page.getByText(text)).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });
  });

  test("no celular o FAB abre a captura numa folha inferior", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/projetos");
    await page.getByRole("button", { name: "Capturar" }).click({
      timeout: NAVIGATION_TIMEOUT,
    });
    const sheet = page.getByRole("dialog", { name: "Capturar ideia" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByLabel("Ideia")).toBeFocused();
    await sheet.getByLabel("Ideia").fill(`Celular ${uid()}`);
    await sheet.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Ideia salva na caixa de entrada")).toBeVisible();
    await expect(sheet).toBeHidden();
  });

  test("Descartar remove da caixa e o snackbar permite desfazer", async ({
    page,
    seedClient,
  }) => {
    const text = `Descartar E2E ${uid()}`;
    await createInboxItem(seedClient, text);

    await page.goto("/caixa");
    const row = page.getByRole("listitem").filter({ hasText: text });
    await expect(row).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    await row.getByRole("button", { name: "Descartar" }).click();
    await expect(page.getByText(text)).toBeHidden();

    await page.getByRole("button", { name: "Desfazer" }).click();
    await expect(page.getByText(text)).toBeVisible();
  });
});
