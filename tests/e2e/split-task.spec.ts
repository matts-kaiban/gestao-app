import { randomUUID } from "node:crypto";
import {
  createProjectFromStructure,
  getProjectBundle,
} from "@/lib/data/projects";
import { expect, test } from "./support/authenticated";

// O servidor E2E roda com AI_MOCK=1: split-task e stage-tasks devolvem as
// fixtures de tests/fixtures/ai. A 1ª visita compila a rota no `next dev`.
const NAVIGATION_TIMEOUT = 30_000;

/** tests/fixtures/ai/split-task.json */
const SPLIT_FIXTURE = [
  "Listar as seções da página",
  "Montar a estrutura em HTML",
  "Aplicar os estilos",
  "Revisar no celular",
];

test.describe("IA no meio do projeto (IA9)", () => {
  test("dividir uma tarefa com IA: revisar, desmarcar uma e substituir no mesmo lugar", async ({
    page,
    seedClient,
  }) => {
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: `Split E2E ${randomUUID().slice(0, 8)}`,
        stages: [
          {
            name: "Design",
            tasks: [
              { title: "Wireframe", weight: 2 },
              { title: "Montar a página inicial", weight: 3 },
              { title: "Versão mobile", weight: 2 },
            ],
          },
        ],
      },
      "user",
    );

    await page.goto(`/projetos/${projectId}`);
    const stage = page.getByRole("region", { name: "Design" });
    await stage
      .getByRole("button", {
        name: "Mais ações para Montar a página inicial",
      })
      .click({ timeout: NAVIGATION_TIMEOUT });
    await page.getByRole("menuitem", { name: "Dividir com IA" }).click();

    const dialog = page.getByRole("dialog", { name: "Dividir com IA" });
    await expect(dialog).toContainText(
      "A primeira parte fica com a descrição, a data, as etiquetas e os anexos da tarefa original.",
    );
    const list = dialog.getByRole("list", { name: "Tarefas sugeridas" });
    await expect(list.getByRole("checkbox")).toHaveCount(4, {
      timeout: NAVIGATION_TIMEOUT,
    });
    // Nada mudou ainda (IA10).
    expect(
      (await getProjectBundle(seedClient, projectId)).tasks.map((t) => t.title),
    ).toContain("Montar a página inicial");

    await dialog
      .getByRole("checkbox", { name: "Incluir Revisar no celular" })
      .click();
    await dialog
      .getByRole("textbox", { name: "Título de Aplicar os estilos" })
      .fill("Aplicar os estilos da marca");
    await dialog
      .getByRole("button", { name: "Substituir por 3 tarefas" })
      .click();

    await expect(page.getByText("Tarefa dividida em 3.")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(
      stage.getByRole("checkbox", { name: "Concluir Montar a página inicial" }),
    ).toHaveCount(0);
    await expect(
      stage.getByRole("checkbox", {
        name: "Concluir Aplicar os estilos da marca",
      }),
    ).toBeVisible();

    const { tasks } = await getProjectBundle(seedClient, projectId);
    expect(
      [...tasks].sort((a, b) => a.position - b.position).map((t) => t.title),
    ).toEqual([
      "Wireframe",
      SPLIT_FIXTURE[0],
      SPLIT_FIXTURE[1],
      "Aplicar os estilos da marca",
      "Versão mobile",
    ]);
  });

  test("sugerir tarefas com IA para uma etapa vazia: revisar e adicionar", async ({
    page,
    seedClient,
  }) => {
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: `Etapa E2E ${randomUUID().slice(0, 8)}`,
        stages: [
          { name: "Design", tasks: [{ title: "Wireframe", weight: 2 }] },
          { name: "Lançamento", tasks: [] },
        ],
      },
      "user",
    );

    await page.goto(`/projetos/${projectId}`);
    await page
      .getByRole("button", { name: "Ações da etapa Lançamento" })
      .click({ timeout: NAVIGATION_TIMEOUT });
    await page
      .getByRole("menuitem", { name: "Sugerir tarefas com IA" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Sugerir tarefas com IA" });
    // tests/fixtures/ai/stage-tasks.json: 3 tarefas.
    await expect(dialog.getByRole("checkbox")).toHaveCount(3, {
      timeout: NAVIGATION_TIMEOUT,
    });
    await dialog
      .getByRole("checkbox", { name: "Incluir Entrega e handoff" })
      .click();
    await dialog.getByRole("button", { name: "Adicionar 2 tarefas" }).click();
    // O toast só aparece depois da gravação no banco, que sob carga passa dos
    // 5 s padrão (e o toast some em ~4 s depois de aparecer).
    await expect(page.getByText("2 tarefas adicionadas.")).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });

    const stage = page.getByRole("region", { name: "Lançamento" });
    await expect(
      stage.getByRole("checkbox", { name: "Concluir Rodada de revisão final" }),
    ).toBeVisible();
    const { stages, tasks } = await getProjectBundle(seedClient, projectId);
    const launch = stages.find((s) => s.name === "Lançamento")!;
    expect(
      tasks
        .filter((t) => t.stageId === launch.id)
        .sort((a, b) => a.position - b.position)
        .map((t) => t.title),
    ).toEqual(["Rodada de revisão final", "Domínio e publicação"]);
  });

  test('projeto "Não enviar para a IA" não mostra as ações de IA', async ({
    page,
    seedClient,
  }) => {
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: `Sem IA E2E ${randomUUID().slice(0, 8)}`,
        stages: [{ name: "Etapa", tasks: [{ title: "Sigilosa", weight: 2 }] }],
      },
      "user",
    );
    const { error } = await seedClient
      .from("projects")
      .update({ ai_disabled: true })
      .eq("id", projectId);
    if (error) throw error;

    await page.goto(`/projetos/${projectId}`);
    await page
      .getByRole("button", { name: "Mais ações para Sigilosa" })
      .click({ timeout: NAVIGATION_TIMEOUT });
    await expect(
      page.getByRole("menuitem", { name: "Apagar tarefa" }),
    ).toBeVisible();
    await expect(
      page.getByRole("menuitem", { name: "Dividir com IA" }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Ações da etapa Etapa" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Renomear etapa" }),
    ).toBeVisible();
    await expect(
      page.getByRole("menuitem", { name: "Sugerir tarefas com IA" }),
    ).toHaveCount(0);
  });
});
