import { randomUUID } from "node:crypto";
import {
  createProjectFromStructure,
  getProjectBundle,
} from "@/lib/data/projects";
import { updateTask } from "@/lib/data/tasks";
import { expect, test } from "./support/authenticated";

const NAV_LABELS = [
  "Hoje",
  "Caixa",
  "Projetos",
  "Kanban",
  "Todas",
  "Configurações",
];

test.describe("shell do app", () => {
  let projectName: string;

  test.beforeEach(async ({ seedClient }) => {
    // Leve (1) aberta + pesada (3) concluída = 75%.
    projectName = `Projeto E2E ${randomUUID().slice(0, 8)}`;
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: projectName,
        stages: [
          {
            name: "Etapa única",
            tasks: [
              { title: "Leve", weight: 1 },
              { title: "Pesada", weight: 3 },
            ],
          },
        ],
      },
      "user",
    );
    const { tasks } = await getProjectBundle(seedClient, projectId);
    await updateTask(seedClient, tasks.find((t) => t.title === "Pesada")!.id, {
      status: "done",
    });
  });

  test("/projetos mostra a navegação, o FAB Capturar e o projeto com o progresso", async ({
    page,
  }) => {
    await page.goto("/projetos");
    await expect(page).toHaveURL(/\/projetos$/);

    const rail = page.getByTestId("nav-rail");
    await expect(rail).toBeVisible();
    await expect(page.getByTestId("nav-bar")).toBeHidden();
    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    for (const label of NAV_LABELS) {
      await expect(nav.getByRole("link", { name: label })).toBeVisible();
    }
    await expect(nav.getByRole("link", { name: "Projetos" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("button", { name: "Capturar" })).toBeVisible();

    await expect(
      page.getByRole("heading", { name: projectName }),
    ).toBeVisible();
    await expect(
      page.getByRole("progressbar", {
        name: `Progresso de ${projectName}: 75%`,
      }),
    ).toHaveAttribute("aria-valuenow", "75");
  });

  test("no celular (375×812) mostra a navigation bar em vez do rail", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/projetos");

    await expect(page.getByTestId("nav-bar")).toBeVisible();
    await expect(page.getByTestId("nav-rail")).toBeHidden();
    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    for (const label of NAV_LABELS) {
      await expect(nav.getByRole("link", { name: label })).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "Capturar" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: projectName }),
    ).toBeVisible();

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });

  test("o FAB Capturar abre a captura rápida sem sair da página", async ({
    page,
  }) => {
    await page.goto("/projetos");
    await page.getByRole("button", { name: "Capturar" }).click();
    await expect(
      page.getByRole("dialog", { name: "Capturar ideia" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/projetos$/);
  });
});
