import { randomUUID } from "node:crypto";
import { createProject } from "@/lib/data/projects";
import { createTask } from "@/lib/data/tasks";
import { todayInSaoPaulo } from "@/lib/domain/dates";
import { expect, test } from "./support/authenticated";

// A primeira visita compila a rota no `next dev`: folga só na espera após navegar.
const NAVIGATION_TIMEOUT = 20_000;

const uid = () => randomUUID().slice(0, 8);

/** `today` + n dias (calendário, sem fuso). */
function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

test.describe("Hoje", () => {
  test("recorrente aparece, ao concluir some; 'Avançar em' com 'Hoje não' some só hoje", async ({
    page,
    seedClient,
  }) => {
    const today = todayInSaoPaulo(new Date());
    const habit = `Ver videoaula DS Itaú ${uid()}`;
    const projectName = `App ${uid()}`;
    const projectId = await createProject(seedClient, { name: projectName });
    const habitTask = await createTask(seedClient, {
      title: habit,
      recurrence: { type: "timesPerWeek", times: 3 },
    });
    const overdue = `Atrasada ${uid()}`;
    await createTask(seedClient, {
      title: overdue,
      projectId,
      dueDate: addDays(today, -2),
    });

    await page.goto("/hoje");
    await expect(page.getByRole("heading", { name: "Hoje", level: 1 })).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });

    // Seções, na ordem: atrasadas, recorrentes, projetos.
    const row = page.getByRole("listitem").filter({ hasText: habit });
    await expect(row).toBeVisible();
    await expect(row).toContainText("0 de 3 nesta semana");
    const overdueRow = page.getByRole("listitem").filter({ hasText: overdue });
    await expect(overdueRow).toContainText(projectName);
    await expect(
      page.getByRole("heading", { name: "Atrasadas" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Recorrentes" }),
    ).toBeVisible();

    // Concluir a recorrente: some e grava a conclusão de hoje.
    await page.getByRole("checkbox", { name: `Concluir ${habit}` }).click();
    await expect(row).toHaveCount(0);
    await expect(page.getByText("Tarefa concluída")).toBeVisible();
    await expect
      .poll(async () => {
        const { data } = await seedClient
          .from("task_completions")
          .select("date")
          .eq("task_id", habitTask.id);
        return data?.map((r) => r.date);
      })
      .toEqual([today]);
    await page.reload();
    await expect(
      page.getByRole("link", { name: new RegExp(`Avançar em ${projectName}`) }),
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    await expect(page.getByText(habit)).toHaveCount(0);

    // "Hoje não": a linha do projeto some e volta amanhã (a data gravada é hoje).
    await page
      .getByRole("button", { name: `Mais ações para ${projectName}` })
      .click();
    await page.getByRole("menuitem", { name: "Hoje não" }).click();
    await expect(
      page.getByRole("link", { name: new RegExp(`Avançar em ${projectName}`) }),
    ).toHaveCount(0);
    await expect
      .poll(async () => {
        const { data } = await seedClient
          .from("today_hidden")
          .select("date")
          .eq("project_id", projectId);
        return data?.map((r) => r.date);
      })
      .toEqual([today]);
    await page.reload();
    await expect(page.getByText(overdue)).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });
    await expect(
      page.getByRole("link", { name: new RegExp(`Avançar em ${projectName}`) }),
    ).toHaveCount(0);
  });

  test("concluir tarefa comum e desfazer pelo aviso", async ({
    page,
    seedClient,
  }) => {
    const today = todayInSaoPaulo(new Date());
    const title = `Enviar proposta ${uid()}`;
    const task = await createTask(seedClient, { title, dueDate: today });

    await page.goto("/hoje");
    const row = page.getByRole("listitem").filter({ hasText: title });
    await expect(row).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    await page.getByRole("checkbox", { name: `Concluir ${title}` }).click();
    await expect(row).toHaveCount(0);

    await page.getByRole("button", { name: "Desfazer" }).click();
    await expect(row).toBeVisible();
    await expect
      .poll(async () => {
        const { data } = await seedClient
          .from("tasks")
          .select("status")
          .eq("id", task.id)
          .single();
        return data?.status;
      })
      .toBe("todo");
  });
});

test.describe("Todas as tarefas", () => {
  test("abas Sem data e Próximas, filtro por projeto e detalhe", async ({
    page,
    seedClient,
  }) => {
    const today = todayInSaoPaulo(new Date());
    const suffix = uid();
    const projA = await createProject(seedClient, { name: `Proj A ${suffix}` });
    const projB = await createProject(seedClient, { name: `Proj B ${suffix}` });
    const undatedA = `Sem data A ${suffix}`;
    const undatedB = `Sem data B ${suffix}`;
    const soon = `Amanhã ${suffix}`;
    const later = `Depois ${suffix}`;
    const overdue = `Vencida ${suffix}`;
    await createTask(seedClient, { title: undatedA, projectId: projA });
    await createTask(seedClient, { title: undatedB, projectId: projB });
    await createTask(seedClient, { title: soon, projectId: projA, dueDate: addDays(today, 1) });
    await createTask(seedClient, { title: later, projectId: projB, dueDate: addDays(today, 5) });
    await createTask(seedClient, { title: overdue, projectId: projA, dueDate: addDays(today, -1) });
    await createTask(seedClient, {
      title: `Recorrente ${suffix}`,
      recurrence: { type: "daily" },
    });

    await page.goto("/todas");
    await expect(page.getByText(undatedA)).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });
    await expect(page.getByText(undatedB)).toBeVisible();
    await expect(page.getByText(`Recorrente ${suffix}`)).toHaveCount(0);
    await expect(page.getByText(soon)).toHaveCount(0);

    // Filtro por projeto.
    await page.getByRole("button", { name: `Proj A ${suffix}`, exact: true }).click();
    await expect(page.getByText(undatedA)).toBeVisible();
    await expect(page.getByText(undatedB)).toHaveCount(0);
    await page.getByRole("button", { name: "Todos os projetos" }).click();

    // Próximas: de hoje em diante, agrupadas por data; atrasadas ficam no Hoje.
    await page.getByRole("button", { name: "Próximas" }).click();
    await expect(page.getByText(soon)).toBeVisible();
    await expect(page.getByText(later)).toBeVisible();
    await expect(page.getByText(overdue)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Amanhã", exact: true })).toBeVisible();

    // Tocar abre o detalhe.
    await page.getByRole("button", { name: soon }).click();
    await expect(
      page.getByRole("dialog", { name: "Detalhe da tarefa" }).getByLabel("Título"),
    ).toHaveValue(soon);
  });
});
