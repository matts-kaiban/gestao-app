import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`/design com o sistema no modo ${colorScheme === "light" ? "claro" : "escuro"}`, () => {
    test.use({ colorScheme });

    test("/design sem violações de acessibilidade (app só no tema claro)", async ({
      page,
    }) => {
      await page.goto("/design");
      await expect(
        page.getByRole("heading", { level: 1, name: "Design System" }),
      ).toBeVisible();

      const results = await new AxeBuilder({ page })
        .withTags([
          "wcag2a",
          "wcag2aa",
          "wcag21a",
          "wcag21aa",
          "wcag22aa",
          "best-practice",
        ])
        .analyze();
      expect(results.passes.length).toBeGreaterThan(10);
      expect(
        results.violations.map(
          (v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`,
        ),
      ).toEqual([]);
    });
  });
}

// Como no Figma, o app só tem tema claro: o modo escuro do sistema não muda as cores.
test("fica no tema claro mesmo com o sistema no modo escuro", async ({ page }) => {
  const surface = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/design");
  const light = await surface();
  await page.emulateMedia({ colorScheme: "dark" });
  const dark = await surface();
  expect(dark).toBe(light);
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme),
  ).toBe("light");
});

test("cabe em 375px sem rolagem horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/design");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("componentes expõem os estados para tecnologia assistiva", async ({
  page,
}) => {
  await page.goto("/design");

  // Ícone decorativo fica escondido; ícone com label vira imagem nomeada.
  await expect(page.locator('[data-icon="palette"]').first()).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  await expect(page.getByRole("img", { name: "Sobre os pesos" })).toBeVisible();

  // Progresso com aria-valuenow.
  await expect(
    page.getByRole("progressbar", { name: "Progresso do projeto: 68%" }),
  ).toHaveAttribute("aria-valuenow", "68");

  // Navegação: o item ativo tem aria-current e ícone preenchido.
  const rail = page.getByRole("navigation", {
    name: "Exemplo de navigation rail",
  });
  const active = rail.getByRole("link", { name: "Hoje" });
  await expect(active).toHaveAttribute("aria-current", "page");
  // Marca: símbolo do trequi decorativo, nome acessível no link.
  await expect(rail.getByRole("link", { name: "trequi · Início" })).toBeVisible();
  await expect(rail.getByTestId("rail-brand-symbol")).toBeVisible();
  await expect(active.locator("[data-icon]")).toHaveAttribute(
    "data-filled",
    "true",
  );
  await expect(
    rail.getByRole("link", { name: "Caixa" }).locator("[data-icon]"),
  ).toHaveAttribute("data-filled", "false");

  // Segmented button troca a seleção.
  const views = page.getByRole("group", {
    name: "Modo de visualização",
    exact: true,
  });
  await views.getByRole("button", { name: "Kanban" }).click();
  await expect(views.getByRole("button", { name: "Kanban" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(views.getByRole("button", { name: "Lista" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  // Diálogo abre e fecha.
  await page.getByRole("button", { name: "Abrir diálogo" }).click();
  await expect(
    page.getByRole("dialog", { name: "Descartar rascunho?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Snackbar com ação.
  await page.getByRole("button", { name: "Mostrar snackbar" }).click();
  await expect(page.getByText("Tarefa concluída")).toBeVisible();
  await expect(page.getByRole("button", { name: "Desfazer" })).toBeVisible();
});
