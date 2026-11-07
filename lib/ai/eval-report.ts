// Relatório da avaliação da IA (pnpm eval:breakdown). Função pura: sem rede nem disco.
import { redactSecrets } from "./redact";

export type EvalKind = "task" | "project";

export type EvalTask = { title: string; weight: number };
export type EvalStage = { name: string; tasks: EvalTask[] };

export type EvalRow = {
  id: string;
  idea: string;
  expected: EvalKind;
  /** Tipo devolvido pelo `classify`; ausente se a chamada falhou. */
  kind?: EvalKind;
  /** Etapas da `breakdown`; só existe quando kind = project e deu certo. */
  stages?: EvalStage[];
  /** Provedor/modelo de cada chamada feita (classify e breakdown). */
  providers: string[];
  errors: string[];
};

export type EvalReportMeta = {
  /** `YYYY-MM-DD`. */
  date: string;
  mock: boolean;
};

export function countTasks(stages: EvalStage[] | undefined): number {
  return (stages ?? []).reduce((sum, stage) => sum + stage.tasks.length, 0);
}

/** Texto seguro para uma célula de tabela Markdown. */
export function cell(value: string): string {
  return value
    .replace(/\|/g, "\\|")
    .replace(/\s*\r?\n\s*/g, " ")
    .trim();
}

function truncate(value: string, max: number): string {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Quantas ideias simples (expected = task) viraram projeto. */
export function simpleBecameProject(rows: EvalRow[]): number {
  return rows.filter((r) => r.expected === "task" && r.kind === "project")
    .length;
}

export function buildEvalReport(rows: EvalRow[], meta: EvalReportMeta): string {
  const lines: string[] = [];
  lines.push(`# Avaliação da IA — ${meta.date}`);
  lines.push("");
  if (meta.mock) {
    lines.push(
      "> **Rodada com fixtures (`--mock`)**: nenhuma IA real foi chamada. Os números abaixo só provam que o script funciona; não avaliam a qualidade da IA.",
    );
    lines.push("");
  }

  const matched = rows.filter((r) => r.kind === r.expected).length;
  const failed = rows.filter((r) => r.errors.length > 0).length;
  lines.push(
    `- Tipo certo: ${matched} de ${rows.length} ideias`,
    `- Ideias simples que viraram projeto: ${simpleBecameProject(rows)} (critério do plano: 2 ou mais pede ajuste nos prompts)`,
    `- Ideias com erro: ${failed}`,
    "",
  );

  lines.push(
    "| Ideia | Esperado | Obtido | Etapas | Tarefas | Tarefas grandes demais (julgar à mão) | Provedor / modelo | Erros |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
  );
  for (const row of rows) {
    const obtained = row.kind ?? "—";
    const mark = row.kind && row.kind !== row.expected ? " ⚠" : "";
    const stages = row.stages ? String(row.stages.length) : "—";
    const tasks = row.stages ? String(countTasks(row.stages)) : "—";
    const providers = row.providers.length
      ? [...new Set(row.providers)].join(", ")
      : "—";
    const errors = row.errors.length
      ? row.errors.map(redactSecrets).join("; ")
      : "—";
    lines.push(
      `| ${cell(truncate(row.idea, 60))} | ${row.expected} | ${obtained}${mark} |` +
        ` ${stages} | ${tasks} | _(preencher)_ | ${cell(providers)} | ${cell(errors)} |`,
    );
  }
  lines.push("");

  const withStages = rows.filter((r) => r.stages);
  if (withStages.length > 0) {
    lines.push(
      "## Tarefas devolvidas",
      "",
      'Para julgar à mão: marque as tarefas vagas ("trabalhar no projeto") ou grandes demais para uma sessão de trabalho.',
      "",
    );
    for (const row of withStages) {
      lines.push(`### ${cell(truncate(row.idea, 80))}`, "");
      for (const stage of row.stages ?? []) {
        lines.push(`- **${cell(stage.name)}**`);
        for (const task of stage.tasks) {
          lines.push(`  - [ ] ${cell(task.title)} (peso ${task.weight})`);
        }
      }
      lines.push("");
    }
  }

  return `${lines.join("\n").trimEnd()}\n`;
}
