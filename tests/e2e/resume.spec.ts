import { randomUUID } from "node:crypto";
import { createProjectFromStructure } from "@/lib/data/projects";
import { expect, test } from "./support/authenticated";

// O servidor E2E roda com AI_MOCK=1: a nota sugerida vem de
// tests/fixtures/ai/resume-note.json. A 1ª visita compila a rota no `next dev`.
const NAVIGATION_TIMEOUT = 30_000;

// Só existe uma sessão aberta por usuário e o usuário do E2E é compartilhado:
// estes testes rodam um depois do outro.
test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ seedClient }) => {
  const { error } = await seedClient
    .from("work_sessions")
    .update({ ended_at: new Date().toISOString() })
    .is("ended_at", null);
  if (error) throw error;
});

function newProject(
  client: Parameters<typeof createProjectFromStructure>[0],
  label: string,
) {
  const name = `${label} ${randomUUID().slice(0, 8)}`;
  return createProjectFromStructure(
    client,
    {
      name,
      stages: [
        {
          name: "Construção",
          tasks: [
            { title: `Primeira ${name}`, weight: 1 },
            { title: `Segunda ${name}`, weight: 2 },
          ],
        },
      ],
    },
    "user",
  ).then((id) => ({ id, name }));
}

test.describe("sessão de trabalho e ponto de retomada", () => {
  test("Continuar, concluir tarefa, Encerrar sessão com a nota sugerida e ver o card atualizado", async ({
    page,
    seedClient,
  }) => {
    const { id, name } = await newProject(seedClient, "Retomada");
    await page.goto(`/projetos/${id}`);

    const card = page.getByRole("region", { name: "Onde você parou" });
    const nextTask = card.getByTestId("next-task");
    await expect(nextTask).toHaveText(`Primeira ${name}`, {
      timeout: NAVIGATION_TIMEOUT,
    });
    await expect(card.getByTestId("latest-note")).toHaveCount(0);

    await card.getByRole("button", { name: "Continuar" }).click();
    await expect(card.getByTestId("session-chip")).toHaveText(
      /Em sessão desde \d{2}:\d{2}/,
    );

    // Trabalho na sessão: concluir a primeira tarefa.
    await page.getByRole("checkbox", { name: `Concluir Primeira ${name}` }).click();
    await expect(nextTask).toHaveText(`Segunda ${name}`);

    await card.getByRole("button", { name: "Encerrar sessão" }).click();
    const dialog = page.getByRole("dialog", { name: "Encerrar sessão" });
    const field = dialog.getByRole("textbox", { name: "Nota de retomada" });
    // A sugestão (mock) já chega preenchida, para aceitar ou editar.
    await expect(field).toHaveValue(/Terminei o wireframe/, {
      timeout: NAVIGATION_TIMEOUT,
    });
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(dialog).toBeHidden();

    await expect(card.getByText(/Terminei o wireframe/)).toBeVisible();
    await expect(nextTask).toHaveText(`Segunda ${name}`);
    await expect(card.getByTestId("session-chip")).toHaveCount(0);
    await expect(page.getByText("Você não deixou uma nota")).toHaveCount(0);

    // Diário: a nota salva aparece no card "Diário de notas".
    const diary = page.getByRole("region", { name: "Diário de notas" });
    await expect(
      diary
        .getByRole("list", { name: "Notas do diário" })
        .getByText(/Terminei o wireframe/),
    ).toBeVisible();

    const { count } = await seedClient
      .from("work_sessions")
      .select("id", { count: "exact", head: true })
      .is("ended_at", null);
    expect(count).toBe(0);
  });

  test("reabrir o diálogo reaproveita a sugestão; só 'Sugerir com IA' chama a IA de novo", async ({
    page,
    seedClient,
  }) => {
    const { id } = await newProject(seedClient, "Cache");
    let calls = 0;
    await page.route("**/api/ai/resume-note", async (route) => {
      calls++;
      await route.continue();
    });
    await page.goto(`/projetos/${id}`);
    const card = page.getByRole("region", { name: "Onde você parou" });
    await card.getByRole("button", { name: "Continuar" }).click({
      timeout: NAVIGATION_TIMEOUT,
    });

    const open = async () => {
      await card.getByRole("button", { name: "Encerrar sessão" }).click();
      const dialog = page.getByRole("dialog", { name: "Encerrar sessão" });
      await expect(
        dialog.getByRole("textbox", { name: "Nota de retomada" }),
      ).toHaveValue(/Terminei o wireframe/, { timeout: NAVIGATION_TIMEOUT });
      return dialog;
    };

    const dialog = await open();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await open();
    expect(calls).toBe(1);

    await page
      .getByRole("dialog", { name: "Encerrar sessão" })
      .getByRole("button", { name: "Sugerir com IA" })
      .click();
    await expect.poll(() => calls).toBe(2);
  });

  test("'Sugerir com IA' com nota digitada mostra prévia sem apagar o texto; 'Usar sugestão' substitui", async ({
    page,
    seedClient,
  }) => {
    const { id } = await newProject(seedClient, "Previa");
    await page.goto(`/projetos/${id}`);
    const card = page.getByRole("region", { name: "Onde você parou" });
    await card.getByRole("button", { name: "Continuar" }).click({
      timeout: NAVIGATION_TIMEOUT,
    });
    await card.getByRole("button", { name: "Encerrar sessão" }).click();
    const dialog = page.getByRole("dialog", { name: "Encerrar sessão" });
    const field = dialog.getByRole("textbox", { name: "Nota de retomada" });
    await expect(field).toHaveValue(/Terminei o wireframe/, {
      timeout: NAVIGATION_TIMEOUT,
    });

    await field.fill("Minha nota escrita à mão");
    await dialog.getByRole("button", { name: "Sugerir com IA" }).click();
    const preview = dialog.getByRole("group", { name: "Sugestão da IA" });
    await expect(preview.getByText(/Terminei o wireframe/)).toBeVisible();
    await expect(field).toHaveValue("Minha nota escrita à mão");

    await preview.getByRole("button", { name: "Descartar" }).click();
    await expect(preview).toHaveCount(0);
    await expect(field).toHaveValue("Minha nota escrita à mão");

    await dialog.getByRole("button", { name: "Sugerir com IA" }).click();
    await dialog
      .getByRole("group", { name: "Sugestão da IA" })
      .getByRole("button", { name: "Usar sugestão" })
      .click();
    await expect(field).toHaveValue(/Terminei o wireframe/);
  });

  test("falha na sugestão automática não se repete ao reabrir; salvar a nota muda a chave e pede nova sugestão", async ({
    page,
    seedClient,
  }) => {
    const { id } = await newProject(seedClient, "Erro");
    let calls = 0;
    let fail = true;
    await page.route("**/api/ai/resume-note", async (route) => {
      calls++;
      if (!fail) return route.continue();
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "A IA gratuita atingiu o limite agora. Você pode escrever a nota." }),
      });
    });
    await page.goto(`/projetos/${id}`);
    const card = page.getByRole("region", { name: "Onde você parou" });
    await card.getByRole("button", { name: "Continuar" }).click({
      timeout: NAVIGATION_TIMEOUT,
    });

    await card.getByRole("button", { name: "Encerrar sessão" }).click();
    const dialog = page.getByRole("dialog", { name: "Encerrar sessão" });
    await expect(dialog.getByTestId("suggest-hint")).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await card.getByRole("button", { name: "Encerrar sessão" }).click();
    await expect(dialog.getByTestId("suggest-hint")).toBeVisible();
    await page.waitForTimeout(500);
    expect(calls).toBe(1);

    // Só o botão tenta de novo; com sucesso, preenche e dá para salvar.
    fail = false;
    await dialog.getByRole("button", { name: "Sugerir com IA" }).click();
    const field = dialog.getByRole("textbox", { name: "Nota de retomada" });
    await expect(field).toHaveValue(/Terminei o wireframe/);
    expect(calls).toBe(2);
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(dialog).toBeHidden();

    // A nota salva muda `latestNote.id`: nova sessão, nova sugestão (chamada 3).
    await expect(card.getByTestId("session-chip")).toHaveCount(0);
    await card.getByRole("button", { name: "Continuar" }).click();
    // Regressão: o diálogo não pode reabrir sozinho com a nova sessão.
    await expect(card.getByTestId("session-chip")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await card.getByRole("button", { name: "Encerrar sessão" }).click();
    await expect(
      page
        .getByRole("dialog", { name: "Encerrar sessão" })
        .getByRole("textbox", { name: "Nota de retomada" }),
    ).toHaveValue(/Terminei o wireframe/, { timeout: NAVIGATION_TIMEOUT });
    expect(calls).toBe(3);
  });

  test("limite da IA na sugestão automática vira dica discreta, sem alerta", async ({
    page,
    seedClient,
  }) => {
    const { id } = await newProject(seedClient, "Limite");
    await page.route("**/api/ai/resume-note", (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: "A IA gratuita atingiu o limite agora. Você pode escrever a nota.",
        }),
      }),
    );
    await page.goto(`/projetos/${id}`);
    const card = page.getByRole("region", { name: "Onde você parou" });
    await card.getByRole("button", { name: "Continuar" }).click({
      timeout: NAVIGATION_TIMEOUT,
    });
    await card.getByRole("button", { name: "Encerrar sessão" }).click();
    const dialog = page.getByRole("dialog", { name: "Encerrar sessão" });
    await expect(dialog.getByTestId("suggest-hint")).toHaveText(
      "A IA gratuita atingiu o limite agora. Você pode escrever a nota.",
      { timeout: NAVIGATION_TIMEOUT },
    );
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    await dialog
      .getByRole("textbox", { name: "Nota de retomada" })
      .fill("Escrevi eu mesmo");
    await expect(dialog.getByRole("button", { name: "Salvar" })).toBeEnabled();
  });

  test("trocar de projeto encerra a sessão anterior e pede a nota (Pular); a central avisa que faltou a nota", async ({
    page,
    seedClient,
  }) => {
    const a = await newProject(seedClient, "Projeto A");
    const b = await newProject(seedClient, "Projeto B");

    await page.goto(`/projetos/${a.id}`);
    const cardA = page.getByRole("region", { name: "Onde você parou" });
    await cardA.getByRole("button", { name: "Continuar" }).click();
    await expect(cardA.getByTestId("session-chip")).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });

    await page.goto(`/projetos/${b.id}`);
    const cardB = page.getByRole("region", { name: "Onde você parou" });
    await cardB.getByRole("button", { name: "Continuar" }).click({
      timeout: NAVIGATION_TIMEOUT,
    });

    const dialog = page.getByRole("dialog", { name: "Sessão anterior encerrada" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(`“${a.name}”`)).toBeVisible();
    await dialog.getByRole("button", { name: "Pular" }).click();
    await expect(dialog).toBeHidden();
    await expect(cardB.getByTestId("session-chip")).toBeVisible();

    // Nunca duas abertas, e a sessão do A terminou.
    const { data: open } = await seedClient
      .from("work_sessions")
      .select("project_id")
      .is("ended_at", null);
    expect(open?.map((s) => s.project_id)).toEqual([b.id]);

    // No projeto A faltou a nota: banner com "Escrever nota".
    await page.goto(`/projetos/${a.id}`);
    await expect(page.getByText("Você não deixou uma nota da última vez")).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });
    await page.getByRole("button", { name: "Escrever nota" }).click();
    const noteDialog = page.getByRole("dialog", { name: "Escrever nota" });
    await noteDialog
      .getByRole("textbox", { name: "Nota de retomada" })
      .fill("Parei no briefing");
    await noteDialog.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Você não deixou uma nota")).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "Onde você parou" }).getByText("Parei no briefing"),
    ).toBeVisible();
  });
});
