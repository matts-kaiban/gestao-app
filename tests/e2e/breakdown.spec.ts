import { randomUUID } from "node:crypto";
import { listInbox } from "@/lib/data/inbox";
import { getProjectBundle } from "@/lib/data/projects";
import { expect, test } from "./support/authenticated";

// O servidor E2E roda com AI_MOCK=1: classify e breakdown devolvem as fixtures
// de tests/fixtures/ai (Alfamarine). A 1ª visita compila a rota no `next dev`.
const NAVIGATION_TIMEOUT = 30_000;

const IDEA = "criar um novo site para a Alfamarine";

/** Etapas e tarefas de tests/fixtures/ai/breakdown.json. */
const FIXTURE: Record<string, string[]> = {
  Descoberta: [
    "Briefing com o cliente",
    "Analisar o site atual",
    "Buscar referências e concorrentes",
    "Definir mapa do site",
  ],
  Design: [
    "Wireframe com IA",
    "Refinar no Figma",
    "Versão mobile",
    "Validar com o cliente",
  ],
  Conteúdo: ["Pedir textos e fotos", "Revisar textos (SEO)"],
  Desenvolvimento: [
    "Montar as páginas",
    "Ajustes de responsivo",
    "Formulário de contato",
  ],
  Lançamento: [
    "Rodada de revisão final",
    "Domínio e publicação",
    "Entrega e handoff",
  ],
};

test.describe("quebra do projeto pela IA", () => {
  test("Alfamarine: capturar, processar, responder, desmarcar 1 tarefa e criar", async ({
    page,
    seedClient,
  }) => {
    // Capturar e abrir o processamento (Ctrl+Enter).
    await page.goto("/capturar");
    const field = page.getByLabel("Ideia");
    await expect(field).toBeFocused({ timeout: NAVIGATION_TIMEOUT });
    await field.fill(IDEA);
    await field.press("Control+Enter");
    await expect(page).toHaveURL(/\/caixa\?processar=[0-9a-f-]{36}$/, {
      timeout: NAVIGATION_TIMEOUT,
    });
    const itemId = new URL(page.url()).searchParams.get("processar")!;

    // Perguntas em chips (no máximo 3).
    const questions = page.getByRole("group", { name: /pergunta/i });
    await expect(questions).toHaveCount(3, { timeout: NAVIGATION_TIMEOUT });
    await page.getByRole("button", { name: "Freela", exact: true }).click();
    await page
      .getByRole("button", { name: "Site antigo + marca pronta" })
      .click();
    await page.getByRole("button", { name: "Fim de dezembro" }).click();
    await expect(
      page.getByRole("button", { name: "Freela", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Gerar etapas" }).click();

    // Revisão: nada foi criado ainda (IA10).
    const review = page.getByRole("region", { name: "Revisar sugestão" });
    await expect(review).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    await expect(review.getByText("5 etapas · 16 de 16 tarefas")).toBeVisible();
    await expect(
      review.getByRole("textbox", { name: "Nome do projeto" }),
    ).toHaveValue("Novo site da Alfamarine");
    await expect(
      review.getByRole("button", { name: "Pedir outra versão" }),
    ).toBeEnabled();

    const projectName = `Novo site da Alfamarine ${randomUUID().slice(0, 6)}`;
    await review
      .getByRole("textbox", { name: "Nome do projeto" })
      .fill(projectName);
    await review
      .getByRole("checkbox", { name: "Incluir Formulário de contato" })
      .click();
    await expect(review.getByText("5 etapas · 15 de 16 tarefas")).toBeVisible();

    await review.getByRole("button", { name: "Criar projeto" }).click();

    // Abre a central do projeto novo.
    await expect(page).toHaveURL(/\/projetos\/[0-9a-f-]{36}$/, {
      timeout: NAVIGATION_TIMEOUT,
    });
    await expect(
      page.getByRole("heading", { level: 1, name: projectName }),
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    const projectId = page.url().split("/").pop()!;

    for (const stage of Object.keys(FIXTURE)) {
      await expect(page.getByRole("region", { name: stage })).toBeVisible();
    }
    await expect(page.getByText("Formulário de contato")).toHaveCount(0);

    // No banco: etapas da fixture na ordem, menos a tarefa desmarcada.
    const { stages, tasks } = await getProjectBundle(seedClient, projectId);
    const saved = Object.fromEntries(
      [...stages]
        .sort((a, b) => a.position - b.position)
        .map((s) => [
          s.name,
          tasks
            .filter((t) => t.stageId === s.id)
            .sort((a, b) => a.position - b.position)
            .map((t) => t.title),
        ]),
    );
    expect(saved).toEqual({
      ...FIXTURE,
      Desenvolvimento: ["Montar as páginas", "Ajustes de responsivo"],
    });

    // A sugestão guarda a versão final (aprendizado) e o item saiu da caixa.
    const { data: suggestion } = await seedClient
      .from("ai_suggestions")
      .select("final_json, project_id")
      .eq("inbox_item_id", itemId)
      .eq("kind", "breakdown")
      .single();
    expect(suggestion?.project_id).toBe(projectId);
    expect(JSON.stringify(suggestion?.final_json)).not.toContain(
      "Formulário de contato",
    );
    expect(
      (await listInbox(seedClient, "new")).some((row) => row.id === itemId),
    ).toBe(false);

    await page.goto("/caixa");
    await expect(
      page.getByRole("heading", { name: "Caixa de entrada" }),
    ).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });
    await expect(
      page.getByRole("listitem").filter({ hasText: IDEA }),
    ).toHaveCount(0);
  });

  test("IA indisponível: mostra o aviso, mantém o item e permite tentar de novo", async ({
    page,
    seedClient,
  }) => {
    const text = `Ideia sem IA ${randomUUID().slice(0, 8)}`;
    const { data: item, error } = await seedClient
      .from("inbox_items")
      .insert({ text })
      .select("id")
      .single();
    if (error) throw error;

    let calls = 0;
    await page.route("**/api/ai/classify", async (route) => {
      calls++;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error:
            "A IA gratuita atingiu o limite agora. O item continua na caixa de entrada.",
        }),
      });
    });

    await page.goto(`/caixa?processar=${item.id}`);
    await expect(
      page.getByText(
        "A IA gratuita atingiu o limite agora. O item continua na caixa de entrada.",
      ),
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    await expect(page.getByText(text)).toBeVisible();

    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect.poll(() => calls).toBe(2);
    expect(
      (await listInbox(seedClient, "new")).some((row) => row.id === item.id),
    ).toBe(true);
  });

  test("pedir outra versão: com edições, confirma antes e troca pela nova sugestão", async ({
    page,
    seedClient,
  }) => {
    const { data: item, error } = await seedClient
      .from("inbox_items")
      .insert({ text: `Outra versão E2E ${randomUUID().slice(0, 8)}` })
      .select("id")
      .single();
    if (error) throw error;

    await page.goto(`/caixa?processar=${item.id}`);
    await page
      .getByRole("button", { name: "Pular" })
      .click({ timeout: NAVIGATION_TIMEOUT });
    const review = page.getByRole("region", { name: "Revisar sugestão" });
    await expect(review).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    await expect(review.getByText("5 etapas · 16 de 16 tarefas")).toBeVisible();

    // Com uma edição, pede confirmação; cancelar mantém a edição.
    const nameField = review.getByRole("textbox", { name: "Nome do projeto" });
    await nameField.fill("Nome que eu editei");
    await review.getByRole("button", { name: "Pedir outra versão" }).click();
    const confirm = page.getByRole("dialog", { name: "Pedir outra versão?" });
    await expect(
      confirm.getByText("Suas edições serão substituídas"),
    ).toBeVisible();
    await confirm.getByRole("button", { name: "Cancelar" }).click();
    await expect(nameField).toHaveValue("Nome que eu editei");

    const sent = page.waitForRequest("**/api/ai/breakdown");
    await review.getByRole("button", { name: "Pedir outra versão" }).click();
    await confirm.getByRole("button", { name: "Pedir outra versão" }).click();
    // Vai a estrutura atual, já editada, como `previous`.
    const body = (await sent).postDataJSON() as {
      previous?: { name: string };
    };
    expect(body.previous?.name).toBe("Nome que eu editei");

    // tests/fixtures/ai/regenerate.json: 4 etapas, 9 tarefas.
    await expect(review.getByText("4 etapas · 9 de 9 tarefas")).toBeVisible({
      timeout: NAVIGATION_TIMEOUT,
    });
    await expect(nameField).toHaveValue("Novo site da Alfamarine");
    const { count } = await seedClient
      .from("ai_suggestions")
      .select("id", { count: "exact", head: true })
      .eq("inbox_item_id", item.id)
      .eq("kind", "regenerate");
    expect(count).toBe(1);
  });

  test("revisão: pular perguntas, reordenar pelo teclado e esvaziar uma etapa", async ({
    page,
    seedClient,
  }) => {
    const { data: item, error } = await seedClient
      .from("inbox_items")
      .insert({ text: `Site E2E ${randomUUID().slice(0, 8)}` })
      .select("id")
      .single();
    if (error) throw error;

    // Janela alta: a revisão cabe inteira. Com rolagem, o KeyboardSensor do
    // dnd-kit usa a 1ª seta para rolar a página em vez de mover a tarefa.
    await page.setViewportSize({ width: 1280, height: 2400 });
    await page.goto(`/caixa?processar=${item.id}`);
    await page
      .getByRole("button", { name: "Pular" })
      .click({ timeout: NAVIGATION_TIMEOUT });
    const review = page.getByRole("region", { name: "Revisar sugestão" });
    await expect(review).toBeVisible({ timeout: NAVIGATION_TIMEOUT });
    // Teclado: espaço pega, seta para cima, espaço solta.
    const conteudo = review.getByRole("list", { name: "Tarefas de Conteúdo" });
    await review
      .getByRole("button", { name: "Mover tarefa Revisar textos (SEO)" })
      .focus();
    await page.keyboard.press("Space");
    await expect(page.locator("[data-dragging]")).toHaveCount(1);
    await page.keyboard.press("ArrowUp");
    // Solta só depois que o dnd-kit registrou o novo lugar (anúncio ao leitor).
    await expect(page.locator('[id^="DndLiveRegion"]')).toContainText(
      "sobre tarefa Pedir textos e fotos",
    );
    await page.keyboard.press("Space");
    await expect(conteudo.getByRole("checkbox").first()).toHaveAccessibleName(
      "Incluir Revisar textos (SEO)",
    );
    await expect(conteudo.getByRole("checkbox").last()).toHaveAccessibleName(
      "Incluir Pedir textos e fotos",
    );

    // Etapa sem nenhuma tarefa marcada não será criada (e a tela avisa).
    for (const title of ["Revisar textos (SEO)", "Pedir textos e fotos"])
      await review.getByRole("checkbox", { name: `Incluir ${title}` }).click();
    await expect(review.getByText("4 etapas · 14 de 16 tarefas")).toBeVisible();
    await expect(
      review.getByText(
        "A etapa “Conteúdo” ficou sem tarefas marcadas e não será criada.",
      ),
    ).toBeVisible();
  });
});
