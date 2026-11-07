import { readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";

const file = path.resolve(
  import.meta.dirname,
  "../../.github/workflows/backup.yml",
);
const text = readFileSync(file, "utf8");
const workflow = parse(text) as {
  on: {
    schedule: { cron: string }[];
    workflow_dispatch: unknown;
  };
  concurrency: { group: string; "cancel-in-progress": boolean };
  permissions: Record<string, string>;
  jobs: Record<string, { steps: { name?: string; run?: string }[] }>;
};

describe("backup.yml", () => {
  it("roda todo dia às 06:00 UTC e pode ser disparado à mão", () => {
    expect(workflow.on.schedule).toEqual([{ cron: "0 6 * * *" }]);
    expect(workflow.on).toHaveProperty("workflow_dispatch");
  });

  it("não deixa duas execuções se sobreporem", () => {
    expect(workflow.concurrency.group).toBeTruthy();
    expect(workflow.concurrency["cancel-in-progress"]).toBe(false);
  });

  it("tem permissões mínimas e usa os dois secrets", () => {
    expect(workflow.permissions).toEqual({ contents: "read" });
    expect(text).not.toMatch(/set\s+-\w*x/);
    expect(text).toContain("set +x");
    expect(text).toContain("secrets.SUPABASE_DB_URL");
    expect(text).toContain("secrets.BACKUP_REPO_TOKEN");
    expect(text).toContain("gestao-app-backups");
    expect(text).toContain("vars.BACKUP_REPO_OWNER");
  });

  it("faz o pg_dump em formato custom, sem dono, e falha se vier vazio", () => {
    const runs = Object.values(workflow.jobs)
      .flatMap((j) => j.steps)
      .map((s) => s.run ?? "")
      .join("\n");
    expect(runs).toContain("pg_dump --version");
    expect(runs).toContain("pg_dump --no-owner --format=custom");
    expect(runs).toMatch(/\[ ?! -s /);
    expect(runs).toContain("America/Sao_Paulo");
    expect(runs).toContain("RETENTION_DAYS} days ago");
    expect(text).toContain('RETENTION_DAYS: "30"');
  });
});
