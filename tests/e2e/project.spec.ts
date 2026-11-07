import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import {
  createProject,
  createProjectFromStructure,
  getProjectBundle,
} from "@/lib/data/projects";
import { expect, test } from "./support/authenticated";

// A primeira visita a /projetos/[id] compila a rota no `next dev`: mais folga
// só nas esperas logo depois de navegar.
const NAVIGATION_TIMEOUT = 20_000;

const VIEWPORTS = [
  { name: "desktop", size: { width: 1280, height: 800 } },
  { name: "celular (375×812)", size: { width: 375, height: 812 } },
];

/** Cria uma tarefa na etapa pelo campo inline (Enter salva e mantém o campo aberto). */
async function addTask(page: Page, stageName: string, title: string) {
  const stage = page.getByRole("region", { name: stageName });
  const field = stage.getByRole("textbox", { name: "Título da nova tarefa" });
  if (!(await field.isVisible())) {
    await stage.getByRole("button", { name: "Nova tarefa" }).click();
  }
  await field.fill(title);
  await field.press("Enter");
  await expect(
    stage.getByRole("checkbox", { name: `Concluir ${title}` }),
  ).toBeVisible();
}

test.describe("central do projeto", () => {
  for (const viewport of VIEWPORTS) {
    test(`${viewport.name}: projeto manual, 1 etapa, leve + pesada, concluir a pesada → 75%`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport.size);
      const projectName = `Manual E2E ${randomUUID().slice(0, 8)}`;

      await page.goto("/projetos");
      await page.getByRole("button", { name: "Novo projeto" }).click();
      const dialog = page.getByRole("dialog", { name: "Novo projeto" });
      await dialog
        .getByRole("textbox", { name: "Nome do projeto" })
        .fill(projectName);
      await dialog.getByRole("button", { name: "Criar" }).click();

      await expect(page).toHaveURL(/\/projetos\/[0-9a-f-]{36}$/, {
        timeout: NAVIGATION_TIMEOUT,
      });
      await expect(
        page.getByRole("heading", { level: 1, name: projectName }),
      ).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
      await expect(page.getByTestId("project-progress")).toHaveText("0%");

      await page.getByRole("button", { name: "Nova etapa" }).click();
      const stageField = page.getByRole("textbox", {
        name: "Nome da nova etapa",
      });
      await stageField.fill("Construção");
      await stageField.press("Enter");
      const stage = page.getByRole("region", { name: "Construção" });
      await expect(stage).toBeVisible();

      await addTask(page, "Construção", "Leve");
      await addTask(page, "Construção", "Pesada");

      await stage.getByRole("button", { name: "Peso de Pesada: Leve" }).click();
      await page.getByRole("menuitemradio", { name: "Pesada" }).click();
      await expect(
        stage.getByRole("button", { name: "Peso de Pesada: Pesada" }),
      ).toBeVisible();

      await stage.getByRole("checkbox", { name: "Concluir Pesada" }).click();
      await expect(
        stage.getByRole("checkbox", { name: "Concluir Pesada" }),
      ).toHaveAttribute("aria-checked", "true");

      await expect(page.getByTestId("project-progress")).toHaveText("75%");
      await expect(
        page.getByRole("progressbar", {
          name: "Progresso da etapa Construção: 75%",
        }),
      ).toHaveAttribute("aria-valuenow", "75");

      // "Onde você parou": sem nota e com a próxima tarefa aberta.
      const resume = page.getByRole("region", { name: "Onde você parou" });
      await expect(resume).toContainText("Nenhuma nota ainda");
      await expect(resume).toContainText("Leve");
      await expect(
        resume.getByRole("button", { name: "Continuar" }),
      ).toBeVisible();

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
    });
  }

  test("status Arquivado tira o projeto da lista e o mostra em Encerrados", async ({
    page,
    seedClient,
  }) => {
    const projectName = `Arquivar E2E ${randomUUID().slice(0, 8)}`;
    const projectId = await createProject(seedClient, { name: projectName });

    await page.goto(`/projetos/${projectId}`);
    await page
      .getByRole("button", { name: "Status do projeto: Ativo" })
      .click();
    await page.getByRole("menuitemradio", { name: "Arquivado" }).click();
    await expect(
      page.getByRole("button", { name: "Status do projeto: Arquivado" }),
    ).toBeVisible();

    await page.goto("/projetos");
    await expect(page.getByText("Carregando projetos…")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: projectName })).toHaveCount(
      0,
    );

    await page.getByRole("button", { name: "Encerrados" }).click();
    await expect(page).toHaveURL(/\/projetos\?filtro=encerrados$/);
    const link = page.getByRole("link", { name: new RegExp(projectName) });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/projetos/${projectId}$`), {
      timeout: NAVIGATION_TIMEOUT,
    });
  });

  test("reordena tarefa pelo teclado e move tarefa para outra etapa arrastando", async ({
    page,
    seedClient,
  }) => {
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: `Arrastar E2E ${randomUUID().slice(0, 8)}`,
        stages: [
          {
            name: "Etapa A",
            tasks: [
              { title: "Tarefa 1", weight: 1 },
              { title: "Tarefa 2", weight: 1 },
            ],
          },
          { name: "Etapa B", tasks: [{ title: "Tarefa 3", weight: 1 }] },
        ],
      },
      "user",
    );
    const order = async () => {
      const { stages, tasks } = await getProjectBundle(seedClient, projectId);
      return Object.fromEntries(
        stages.map((s) => [
          s.name,
          tasks
            .filter((t) => t.stageId === s.id)
            .sort((a, b) => a.position - b.position)
            .map((t) => t.title),
        ]),
      );
    };

    await page.goto(`/projetos/${projectId}`);
    const stageA = page.getByRole("region", { name: "Etapa A" });
    const stageB = page.getByRole("region", { name: "Etapa B" });
    await expect(stageA.getByRole("checkbox")).toHaveCount(2, {
      timeout: NAVIGATION_TIMEOUT,
    });

    // Teclado: espaço pega, seta para cima, espaço solta.
    const handle = page.getByRole("button", { name: "Mover tarefa Tarefa 2" });
    await handle.focus();
    await page.keyboard.press("Space");
    // O dnd-kit só ouve as setas depois de o arrastar começar e só solta sobre
    // o alvo que já foi calculado e renderizado. Sob carga, a seta e o espaço
    // chegavam antes disso e a tarefa era solta no mesmo lugar. Esperamos os
    // avisos (região aria-live) que o próprio dnd-kit emite a cada passo.
    const announcer = page.locator("[aria-live]").filter({
      hasText: /tarefa/i,
    });
    await expect(page.locator("[data-dragging]")).toHaveCount(1);
    await expect(announcer).toContainText(
      "tarefa Tarefa 2 sobre tarefa Tarefa 2.",
    );
    await page.keyboard.press("ArrowUp");
    await expect(announcer).toContainText(
      "tarefa Tarefa 2 sobre tarefa Tarefa 1.",
    );
    await page.keyboard.press("Space");
    await expect.poll(order).toEqual({
      "Etapa A": ["Tarefa 2", "Tarefa 1"],
      "Etapa B": ["Tarefa 3"],
    });

    // Ponteiro: Tarefa 1 arrastada para baixo da Tarefa 3, na Etapa B.
    const from = await page
      .getByRole("button", { name: "Mover tarefa Tarefa 1" })
      .boundingBox();
    const to = await stageB
      .getByRole("checkbox", { name: "Concluir Tarefa 3" })
      .boundingBox();
    await page.mouse.move(
      from!.x + from!.width / 2,
      from!.y + from!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(from!.x + 10, from!.y + 10, { steps: 5 });
    await page.mouse.move(to!.x, to!.y + to!.height, { steps: 15 });
    await page.mouse.up();
    await expect.poll(order).toEqual({
      "Etapa A": ["Tarefa 2"],
      "Etapa B": ["Tarefa 3", "Tarefa 1"],
    });
    await expect(stageB.getByRole("checkbox")).toHaveCount(2);
  });

  test("Não enviar para a IA fica gravado no projeto", async ({
    page,
    seedClient,
  }) => {
    const projectId = await createProject(seedClient, {
      name: `IA E2E ${randomUUID().slice(0, 8)}`,
    });

    await page.goto(`/projetos/${projectId}`);
    const toggle = page.getByRole("switch", { name: "Não enviar para a IA" });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");

    await expect
      .poll(async () => {
        const { data } = await seedClient
          .from("projects")
          .select("ai_disabled")
          .eq("id", projectId)
          .single();
        return data?.ai_disabled;
      })
      .toBe(true);
  });
});
