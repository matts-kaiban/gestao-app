import { expect, test } from "@playwright/test";

test("rota /hoje sem sessão redireciona para /login", async ({ page }) => {
  await page.goto("/hoje");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("button", { name: "Entrar com Google" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Receber link por e-mail" }),
  ).toBeVisible();
});

test("a raiz sem sessão também vai para /login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("/design continua acessível sem sessão", async ({ page }) => {
  const response = await page.goto("/design");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/design$/);
});

test("rotas /api não redirecionam para o login", async ({ request }) => {
  const response = await request.get("/api/inexistente", {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(404);
});
