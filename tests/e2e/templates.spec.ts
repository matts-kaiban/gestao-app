import { randomUUID } from "node:crypto";
import {
  createProjectFromStructure,
  getProjectBundle,
} from "@/lib/data/projects";
import { expect, test } from "./support/authenticated";

// A primeira visita a cada rota compila no `next dev`: mais folga só nas
// esperas logo depois de navegar.
const NAVIGATION_TIMEOUT = 30_000;

test.describe("modelos (IA8)", () => {
  test("salvar como modelo → novo projeto a partir do modelo", async ({
    page,
    seedClient,
  }) => {
    const suffix = randomUUID().slice(0, 8);
    const sourceName = `Fonte do modelo ${suffix}`;
    const templateName = `Modelo E2E ${suffix}`;
    const newName = `Projeto do modelo ${suffix}`;
    const sourceId = await createProjectFromStructure(
      seedClient,
      {
        name: sourceName,
        stages: [
          {
            name: "Planejar",
            tasks: [
              { title: "Definir escopo", weight: 2 },
              { title: "Montar cronograma", weight: 1 },
            ],
          },
          {
            name: "Executar",
            tasks: [{ title: "Fazer o trabalho", weight: 3 }],
          },
        ],
      },
      "user",
    );
    // Uma concluída na origem: no projeto novo ela volta para "A fazer".
    const source = await getProjectBundle(seedClient, sourceId);
    const done = source.tasks.find((t) => t.title === "Definir escopo")!;
    const { error } = await seedClient
      .from("tasks")
      .update({ status: "done" })
      .eq("id", done.id);
    if (error) throw error;

    await page.goto(`/projetos/${sourceId}`);
    await page
      .getByRole("button", { name: "Mais ações do projeto" })
      .click({ timeout: NAVIGATION_TIMEOUT });
    await page.getByRole("menuitem", { name: "Salvar como modelo" }).click();
    const save = page.getByRole("dialog", { name: "Salvar como modelo" });
    const nameField = save.getByRole("textbox", { name: "Nome do modelo" });
    await expect(nameField).toHaveValue(sourceName);
    await nameField.fill(templateName);
    await save.getByRole("button", { name: "Salvar modelo" }).click();
    await expect(
      page.getByText("Modelo salvo. Use em Novo projeto."),
    ).toBeVisible();
    await expect(save).toHaveCount(0);

    await page.goto("/projetos");
    await page
      .getByRole("button", { name: "Novo projeto" })
      .click({ timeout: NAVIGATION_TIMEOUT });
    const dialog = page.getByRole("dialog", { name: "Novo projeto" });
    await dialog.getByRole("button", { name: "Modelo: Sem modelo" }).click();
    await page
      .getByRole("menuitemradio", {
        name: `${templateName} · 2 etapas, 3 tarefas`,
      })
      .click();
    await expect(
      dialog.getByRole("button", { name: `Modelo: ${templateName}` }),
    ).toBeVisible();
    await dialog
      .getByRole("textbox", { name: "Nome do projeto" })
      .fill(newName);
    await dialog.getByRole("button", { name: "Criar" }).click();

    await expect(page).toHaveURL(/\/projetos\/[0-9a-f-]{36}$/, {
      timeout: NAVIGATION_TIMEOUT,
    });
    await expect(
      page.getByRole("heading", { level: 1, name: newName }),
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    const projectId = page.url().split("/").pop()!;
    expect(projectId).not.toBe(sourceId);

    const planejar = page.getByRole("region", { name: "Planejar" });
    await expect(planejar).toBeVisible();
    await expect(
      planejar.getByRole("checkbox", { name: "Concluir Definir escopo" }),
    ).toHaveAttribute("aria-checked", "false");
    await expect(page.getByRole("region", { name: "Executar" })).toBeVisible();
    await expect(page.getByTestId("project-progress")).toHaveText("0%");

    const { stages, tasks } = await getProjectBundle(seedClient, projectId);
    expect(
      [...stages]
        .sort((a, b) => a.position - b.position)
        .map((s) => [
          s.name,
          tasks
            .filter((t) => t.stageId === s.id)
            .sort((a, b) => a.position - b.position)
            .map((t) => `${t.title}:${t.weight}:${t.status}`),
        ]),
    ).toEqual([
      ["Planejar", ["Definir escopo:2:todo", "Montar cronograma:1:todo"]],
      ["Executar", ["Fazer o trabalho:3:todo"]],
    ]);
  });
});
