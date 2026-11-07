import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { createTask } from "@/lib/data/tasks";
import {
  createProject,
  createProjectFromStructure,
  getProjectBundle,
  updateProject,
} from "@/lib/data/projects";
import { expect, test } from "./support/authenticated";
import { drop, moveOver, pickUp } from "./support/dnd";

// A primeira visita compila a rota no `next dev`: folga só na espera após navegar.
const NAVIGATION_TIMEOUT = 20_000;

const uid = () => randomUUID().slice(0, 8);

/** Arrasta com o ponteiro: pega no centro do card e solta no centro do alvo. */
async function dragTo(page: Page, card: Locator, target: Locator) {
  const from = (await card.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + 10, {
    steps: 5,
  });
  await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 15 });
  await page.mouse.up();
}

const column = (page: Page, name: string) => page.getByRole("region", { name });
const card = (scope: Page | Locator, title: string) =>
  scope.getByRole("button", { name: `Mover tarefa ${title}` });

test.describe("kanban", () => {
  test("arrastar card de A fazer para Feito marca done e atualiza progresso", async ({
    page,
    seedClient,
  }) => {
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: `Kanban E2E ${uid()}`,
        stages: [
          {
            name: "Etapa A",
            tasks: [
              { title: "Leve A", weight: 1 },
              { title: "Pesada A", weight: 3 },
            ],
          },
        ],
      },
      "user",
    );
    const status = async () =>
      (await getProjectBundle(seedClient, projectId)).tasks.map(
        (t) => `${t.title}:${t.status}:${t.completedAt ? "c" : "-"}`,
      );

    await page.goto(`/projetos/${projectId}?view=kanban`);
    await expect(page.getByTestId("project-progress")).toHaveText("0%", {
      timeout: NAVIGATION_TIMEOUT,
    });
    await expect(column(page, "A fazer").getByRole("listitem")).toHaveCount(2);
    await expect(column(page, "Feito").getByRole("listitem")).toHaveCount(0);

    await dragTo(page, card(page, "Pesada A"), column(page, "Feito"));

    await expect(column(page, "Feito").getByText("Pesada A")).toBeVisible();
    await expect(page.getByTestId("project-progress")).toHaveText("75%");
    await expect
      .poll(status)
      .toEqual(expect.arrayContaining(["Pesada A:done:c", "Leve A:todo:-"]));
  });

  test("move um card pelo teclado e tirar de Feito limpa a conclusão", async ({
    page,
    seedClient,
  }) => {
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: `Kanban teclado ${uid()}`,
        stages: [{ name: "Etapa A", tasks: [{ title: "Única", weight: 2 }] }],
      },
      "user",
    );
    const state = async () =>
      (await getProjectBundle(seedClient, projectId)).tasks.map(
        (t) => `${t.status}:${t.completedAt ? "c" : "-"}`,
      );

    await page.goto(`/projetos/${projectId}?view=kanban`);
    await expect(card(page, "Única")).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });

    // Teclado: espaço pega, setas mudam de coluna (o card segue a seta), espaço solta.
    // Os avisos do dnd-kit (support/dnd.ts) dizem quando soltar; depois confere
    // que o card já aparece na coluna.
    const moveByKeyboard = async (
      arrow: "ArrowRight" | "ArrowLeft",
      ...path: string[]
    ) => {
      await pickUp(page, card(page, "Única"));
      for (const name of path) {
        // No kanban o card troca de coluna e o aviso continua "sobre ele
        // mesmo"; o sinal é o card aparecer na coluna e parar de se mexer.
        await moveOver(page, arrow);
        await expect(column(page, name).getByText("Única")).toBeVisible();
      }
      await drop(page);
    };

    await moveByKeyboard("ArrowRight", "Fazendo");
    await expect.poll(state, { timeout: 15_000 }).toEqual(["doing:-"]);

    await moveByKeyboard("ArrowRight", "Feito");
    await expect.poll(state, { timeout: 15_000 }).toEqual(["done:c"]);

    // Voltando para A fazer, completed_at é limpo.
    await moveByKeyboard("ArrowLeft", "Fazendo", "A fazer");
    await expect.poll(state, { timeout: 15_000 }).toEqual(["todo:-"]);
  });

  test("filtra o kanban do projeto por etapa e mostra selo, etiquetas e só tarefas finitas", async ({
    page,
    seedClient,
  }) => {
    const projectId = await createProjectFromStructure(
      seedClient,
      {
        name: `Kanban etapas ${uid()}`,
        stages: [
          { name: "Etapa Um", tasks: [{ title: "Tarefa Um", weight: 1 }] },
          { name: "Etapa Dois", tasks: [{ title: "Tarefa Dois", weight: 2 }] },
        ],
      },
      "user",
    );
    const { tasks } = await getProjectBundle(seedClient, projectId);
    const waiting = tasks.find((t) => t.title === "Tarefa Um")!;
    await seedClient
      .from("tasks")
      .update({ waiting_on: "Cliente" })
      .eq("id", waiting.id);
    const tagName = `etq-${uid()}`;
    const { data: tag } = await seedClient
      .from("tags")
      .insert({ name: tagName, color: "primary" })
      .select("id")
      .single();
    await seedClient
      .from("task_tags")
      .insert({ task_id: waiting.id, tag_id: tag!.id });
    await createTask(seedClient, {
      title: "Recorrente",
      projectId,
      recurrence: { type: "daily" },
    });

    await page.goto(`/projetos/${projectId}?view=kanban`);
    await expect(card(page, "Tarefa Um")).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });
    await expect(card(page, "Tarefa Dois")).toBeVisible();
    await expect(card(page, "Recorrente")).toHaveCount(0);
    const um = page.getByRole("listitem").filter({ hasText: "Tarefa Um" });
    await expect(um.getByText("Aguardando")).toBeVisible();
    await expect(um.getByText(tagName)).toBeVisible();

    await page.getByRole("button", { name: "Etapa Dois", exact: true }).click();
    await expect(card(page, "Tarefa Dois")).toBeVisible();
    await expect(card(page, "Tarefa Um")).toHaveCount(0);

    await page.getByRole("button", { name: "Todas as etapas" }).click();
    await expect(card(page, "Tarefa Um")).toBeVisible();
  });

  test("kanban geral mostra só projetos ativos e filtra por projeto", async ({
    page,
    seedClient,
  }) => {
    const suffix = uid();
    const names = {
      a: `Geral A ${suffix}`,
      b: `Geral B ${suffix}`,
      paused: `Geral pausado ${suffix}`,
    };
    const make = (name: string, title: string) =>
      createProjectFromStructure(
        seedClient,
        { name, stages: [{ name: "E", tasks: [{ title, weight: 1 }] }] },
        "user",
      );
    await make(names.a, `Tarefa A ${suffix}`);
    await make(names.b, `Tarefa B ${suffix}`);
    const pausedId = await make(names.paused, `Tarefa P ${suffix}`);
    await updateProject(seedClient, pausedId, { status: "paused" });
    await createProject(seedClient, { name: `Vazio ${suffix}` });

    await page.goto("/kanban");
    await expect(card(page, `Tarefa A ${suffix}`)).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });
    await expect(card(page, `Tarefa B ${suffix}`)).toBeVisible();
    await expect(card(page, `Tarefa P ${suffix}`)).toHaveCount(0);
    await expect(
      page.getByRole("listitem").filter({ hasText: `Tarefa A ${suffix}` }),
    ).toContainText(names.a);

    await page.getByRole("button", { name: names.b, exact: true }).click();
    await expect(card(page, `Tarefa B ${suffix}`)).toBeVisible();
    await expect(card(page, `Tarefa A ${suffix}`)).toHaveCount(0);

    await page.getByRole("button", { name: "Todos os projetos" }).click();
    await expect(card(page, `Tarefa A ${suffix}`)).toBeVisible();
  });
});
