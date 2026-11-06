import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildLearningContext } from "@/lib/ai/context";
import type { BreakdownResult } from "@/lib/ai/schemas";
import {
  finalizeSuggestion,
  recordSuggestion,
} from "@/lib/data/ai-suggestions";
import { must } from "@/lib/data/mappers";
import {
  createProjectFromStructure,
  type StructureInput,
} from "@/lib/data/projects";
import { createTask, deleteTask } from "@/lib/data/tasks";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

const IDEA = "criar um novo site para a Alfamarine";

/** Estrutura simples com uma etapa e as tarefas dadas. */
function structure(
  name: string,
  tasks: string[],
  categoryId?: string,
): StructureInput {
  return {
    name,
    categoryId: categoryId ?? null,
    stages: [
      {
        name: "Execução",
        estWeeks: 1,
        tasks: tasks.map((title) => ({ title, weight: 1 as const })),
      },
    ],
  };
}

describe.skipIf(!hasTestEnv)("buildLearningContext", () => {
  let client: TestClient;
  let freelaId: string;
  let templateId: string;

  /** Simula uma quebra aceita: sugestão gravada, projeto criado e final_json. */
  async function acceptedBreakdown(
    projectName: string,
    output: string[],
    final: string[],
    opts: { aiDisabled?: boolean } = {},
  ): Promise<string> {
    const outputJson: BreakdownResult = {
      name: projectName,
      stages: [
        {
          name: "Execução",
          estWeeks: 1,
          tasks: output.map((title) => ({ title, weight: 1 })),
        },
      ],
    };
    const suggestionId = await recordSuggestion(client, {
      kind: "breakdown",
      provider: "mock",
      model: "fixture",
      input: {},
      output: outputJson,
      usage: { input: 0, output: 0 },
    });
    const finalStructure = structure(projectName, final);
    const projectId = await createProjectFromStructure(
      client,
      finalStructure,
      "ai",
      suggestionId,
    );
    await finalizeSuggestion(client, suggestionId, finalStructure, projectId);
    if (opts.aiDisabled) {
      must(
        await client
          .from("projects")
          .update({ ai_disabled: true })
          .eq("id", projectId)
          .select("id"),
      );
    }
    return projectId;
  }

  beforeAll(async () => {
    ({ client } = await createTestUser());
    const [freela] = must(
      await client.from("categories").insert({ name: "Freela" }).select("id"),
    );
    freelaId = freela.id;

    // Mesma categoria: duas permitidas e uma bloqueada.
    await createProjectFromStructure(
      client,
      structure("Loja da Joana", ["Briefing com a Joana"], freelaId),
      "user",
    );
    await createProjectFromStructure(
      client,
      structure("Cardápio da Padaria", ["Fotos dos pratos"], freelaId),
      "user",
    );
    const blocked = await createProjectFromStructure(
      client,
      structure("Cliente Sigiloso", ["Tarefa secreta"], freelaId),
      "user",
    );
    // Sem categoria, mas parecidas pelo texto ("site").
    await createProjectFromStructure(
      client,
      structure("Site do Bar do Zé", ["Montar as páginas"]),
      "user",
    );
    await createProjectFromStructure(
      client,
      structure("Site do Escritório", ["Montar as páginas"]),
      "user",
    );
    const blockedSite = await createProjectFromStructure(
      client,
      structure("Site confidencial", ["Tarefa sigilosa"]),
      "user",
    );
    must(
      await client
        .from("projects")
        .update({ ai_disabled: true })
        .in("id", [blocked, blockedSite])
        .select("id"),
    );

    // Revisão inicial: "Formulário de contato" removido em 2 projetos;
    // "Benchmark de concorrentes" adicionado em 2; "Só uma vez" removido em 1.
    const first = await acceptedBreakdown(
      "Hábito primeiro",
      ["Montar páginas", "Formulário de contato", "Só uma vez"],
      // Benchmark entra antes (outro lugar): não é a troca de uma removida.
      ["Benchmark de concorrentes", "Montar páginas"],
    );
    const second = await acceptedBreakdown(
      "Hábito segundo",
      ["Montar páginas", "Formulário de contato", "Ajustes de SEO"],
      ["Montar páginas", "Ajustes de SEO", "Benchmark de concorrentes"],
    );
    // Projeto bloqueado: as edições dele nunca viram hábito.
    await acceptedBreakdown("Bloqueado um", ["Tarefa bloqueada"], [], {
      aiDisabled: true,
    });
    await acceptedBreakdown("Bloqueado dois", ["Tarefa bloqueada"], [], {
      aiDisabled: true,
    });

    // Vida do projeto: "Ajustes de SEO" apagada depois nos 2 projetos.
    for (const projectId of [first, second]) {
      const stage = must(
        await client
          .from("stages")
          .select("id")
          .eq("project_id", projectId)
          .single(),
      );
      const seo = await createTask(client, {
        title: "Ajustes de SEO",
        projectId,
        stageId: stage.id,
        origin: "ai",
      });
      await deleteTask(client, seo.id);
      const own = await createTask(client, {
        title: "Ligar para o cliente",
        projectId,
        stageId: stage.id,
        origin: "user",
      });
      expect(own.title).toBe("Ligar para o cliente");
    }

    const template = must(
      await client
        .from("templates")
        .insert({
          name: "Modelo de site",
          structure_json: structure("Modelo de site", ["Reunião de kickoff"]),
        })
        .select("id")
        .single(),
    );
    templateId = template.id;
  });

  afterAll(async () => {
    await deleteTestUsers();
  });

  it("devolve no máximo 3 referências, primeiro as da mesma categoria", async () => {
    const context = await buildLearningContext(client, {
      categoryId: freelaId,
      ideaText: IDEA,
    });
    const names = context.references.map((r) => r.name);
    expect(names).toHaveLength(3);
    expect(names.slice(0, 2).sort()).toEqual([
      "Cardápio da Padaria",
      "Loja da Joana",
    ]);
    expect(names[2]).toMatch(/^Site do /);
    // A estrutura vem junto: etapas, tarefas e pesos.
    const joana = context.references.find((r) => r.name === "Loja da Joana");
    expect(joana?.stages).toEqual([
      {
        name: "Execução",
        tasks: [{ title: "Briefing com a Joana", weight: 1 }],
      },
    ]);
  });

  it("nunca inclui projeto ai_disabled, nem como referência nem nos hábitos", async () => {
    for (const categoryId of [freelaId, undefined]) {
      const context = await buildLearningContext(client, {
        categoryId,
        ideaText: `${IDEA} site confidencial sigiloso`,
      });
      const text = JSON.stringify(context);
      expect(text).not.toContain("Cliente Sigiloso");
      expect(text).not.toContain("Tarefa secreta");
      expect(text).not.toContain("Site confidencial");
      expect(text).not.toContain("Tarefa bloqueada");
      expect(context.references.length).toBeLessThanOrEqual(3);
    }
  });

  it("sem categoria, usa a busca textual", async () => {
    const context = await buildLearningContext(client, { ideaText: IDEA });
    const names = context.references.map((r) => r.name);
    expect(names.length).toBeGreaterThan(0);
    expect(names.length).toBeLessThanOrEqual(3);
    for (const name of names) expect(name).toMatch(/site/i);
  });

  it("resume as edições que se repetem em 2 ou mais projetos", async () => {
    const { habits } = await buildLearningContext(client, { ideaText: IDEA });
    expect(habits).toContain("costuma remover 'Formulário de contato'");
    expect(habits).toContain("sempre adiciona 'Benchmark de concorrentes'");
    // Apagada depois de criada (task_events), nos 2 projetos.
    expect(habits).toContain("costuma remover 'Ajustes de SEO'");
    // Tarefa própria criada depois (task_events), nos 2 projetos.
    expect(habits).toContain("sempre adiciona 'Ligar para o cliente'");
    expect(habits.join("\n")).not.toContain("Só uma vez");
  });

  it("inclui a estrutura do modelo quando templateId é informado", async () => {
    const context = await buildLearningContext(client, {
      ideaText: IDEA,
      templateId,
    });
    expect(context.template?.stages[0].tasks[0].title).toBe(
      "Reunião de kickoff",
    );
    const without = await buildLearningContext(client, { ideaText: IDEA });
    expect(without.template).toBeUndefined();
  });
});
