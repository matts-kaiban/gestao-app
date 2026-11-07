import { describe, expect, it } from "vitest";
import {
  buildEvalReport,
  countTasks,
  redactSecrets,
  simpleBecameProject,
  type EvalRow,
} from "@/lib/ai/eval-report";

const project: EvalRow = {
  id: "site",
  idea: "Fazer o site | novo da loja",
  expected: "project",
  kind: "project",
  stages: [
    {
      name: "Design",
      tasks: [
        { title: "Wireframe", weight: 2 },
        { title: "Refinar", weight: 3 },
      ],
    },
    { name: "Dev", tasks: [{ title: "Montar páginas", weight: 3 }] },
  ],
  providers: ["google/gemini-x", "google/gemini-x"],
  errors: [],
};
const wrongSimple: EvalRow = {
  id: "ata",
  idea: "Escrever a ata",
  expected: "task",
  kind: "project",
  providers: ["groq/modelo"],
  errors: [],
};
const failed: EvalRow = {
  id: "x",
  idea: "Ideia com erro",
  expected: "project",
  providers: [],
  errors: ["IA indisponível: google/x=rate-limit (HTTP 429)"],
};

describe("redactSecrets", () => {
  it("remove URLs, strings de conexão, chaves e tokens", () => {
    const messages = [
      "falhou em https://generativelanguage.googleapis.com/v1/models?key=AIzaSyA1234567890abcdefghijk",
      "conexão postgresql://postgres.abc:senha123@aws-0-sa.pooler.supabase.com:5432/postgres recusada",
      "Authorization: Bearer eyJhbGciOi.eyJzdWIiOiIx.abcDEF123",
      "api_key=gsk_abcdefghijklmnop1234",
      "token 0123456789abcdef0123456789abcdef0123",
    ];
    const out = messages.map(redactSecrets).join("\n");
    expect(out).not.toMatch(/AIza|senha123|pooler|eyJ|gsk_|0123456789abcdef/);
    expect(out).not.toMatch(/https?:|postgres/);
  });

  it("mantém mensagens normais legíveis", () => {
    const text = "IA indisponível: google/gemini-x=rate-limit (HTTP 429)";
    expect(redactSecrets(text)).toBe(text);
  });

  it("o relatório também redige os erros", () => {
    const report = buildEvalReport(
      [{ ...failed, errors: ["erro em https://x.co/a?key=segredo123456"] }],
      { date: "2026-11-07", mock: false },
    );
    expect(report).not.toContain("segredo123456");
    expect(report).not.toContain("https://");
  });
});

describe("buildEvalReport", () => {
  const report = buildEvalReport([project, wrongSimple, failed], {
    date: "2026-11-07",
    mock: false,
  });

  it("conta etapas e tarefas", () => {
    expect(countTasks(project.stages)).toBe(3);
    expect(report).toMatch(/\| project \| project \| 2 \| 3 \|/);
  });

  it("marca tipo diferente do esperado e conta ideias simples viradas em projeto", () => {
    expect(simpleBecameProject([project, wrongSimple, failed])).toBe(1);
    expect(report).toContain("| task | project ⚠ |");
    expect(report).toContain("Ideias simples que viraram projeto: 1");
    expect(report).toContain("Tipo certo: 1 de 3");
  });

  it("deixa a coluna de tarefas grandes para julgamento manual", () => {
    expect(report).toContain("Tarefas grandes demais (julgar à mão)");
    expect(report).toContain("_(preencher)_");
  });

  it("mostra provedor sem repetir e os erros", () => {
    expect(report).toContain("| google/gemini-x |");
    expect(report).toContain("IA indisponível: google/x=rate-limit (HTTP 429)");
    expect(report).toMatch(/\| Ideia com erro \| project \| — \| — \| — \|/);
  });

  it("escapa | no texto da ideia e lista as tarefas devolvidas", () => {
    expect(report).toContain("Fazer o site \\| novo da loja");
    expect(report).toContain("  - [ ] Refinar (peso 3)");
  });

  it("avisa quando a rodada foi com fixtures", () => {
    const mock = buildEvalReport([project], { date: "2026-11-07", mock: true });
    expect(mock).toContain("--mock");
    expect(report).not.toContain("--mock");
  });
});
