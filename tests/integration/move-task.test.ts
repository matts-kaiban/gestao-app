import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createProjectFromStructure,
  getProjectBundle,
} from "@/lib/data/projects";
import { moveTaskToStage } from "@/lib/data/tasks";
import {
  createTestUser,
  deleteTestUsers,
  hasTestEnv,
  type TestClient,
} from "./helpers";

/** Títulos e posições de cada etapa, na ordem de posição. */
async function layout(sb: TestClient, projectId: string) {
  const { stages, tasks } = await getProjectBundle(sb, projectId);
  return Object.fromEntries(
    stages.map((s) => [
      s.name,
      tasks
        .filter((t) => t.stageId === s.id)
        .sort((a, b) => a.position - b.position)
        .map((t) => `${t.position}:${t.title}`),
    ]),
  );
}

async function seed(sb: TestClient, name: string) {
  const projectId = await createProjectFromStructure(
    sb,
    {
      name,
      stages: [
        {
          name: "A",
          tasks: [
            { title: "a1", weight: 1 },
            { title: "a2", weight: 1 },
            { title: "a3", weight: 1 },
          ],
        },
        {
          name: "B",
          tasks: [
            { title: "b1", weight: 1 },
            { title: "b2", weight: 1 },
          ],
        },
      ],
    },
    "user",
  );
  const bundle = await getProjectBundle(sb, projectId);
  const stage = (n: string) => bundle.stages.find((s) => s.name === n)!.id;
  const task = (t: string) => bundle.tasks.find((x) => x.title === t)!.id;
  return { projectId, stage, task };
}

describe.skipIf(!hasTestEnv)("mover tarefa entre etapas (move_task)", () => {
  let sb: TestClient;
  let other: TestClient;

  beforeAll(async () => {
    ({ client: sb } = await createTestUser());
    ({ client: other } = await createTestUser());
  });

  afterAll(async () => {
    await deleteTestUsers();
  });

  it("move e deixa as posições contíguas 0..n-1 nas duas etapas", async () => {
    const { projectId, stage, task } = await seed(sb, "Mover");
    const ids = [task("b1"), task("a2"), task("b2")];

    await moveTaskToStage(sb, task("a2"), stage("B"), ids);

    expect(await layout(sb, projectId)).toEqual({
      A: ["0:a1", "1:a3"],
      B: ["0:b1", "1:a2", "2:b2"],
    });
  });

  it("etapa de outro projeto do mesmo usuário: falha e não muda nada", async () => {
    const first = await seed(sb, "Origem");
    const second = await seed(sb, "Outro projeto");
    const before = await layout(sb, first.projectId);
    const beforeOther = await layout(sb, second.projectId);

    await expect(
      moveTaskToStage(sb, first.task("a1"), second.stage("B"), [
        second.task("b1"),
        first.task("a1"),
        second.task("b2"),
      ]),
    ).rejects.toThrow();

    expect(await layout(sb, first.projectId)).toEqual(before);
    expect(await layout(sb, second.projectId)).toEqual(beforeOther);
  });

  it("etapa de outro usuário: falha e não muda nada dos dois lados", async () => {
    const mine = await seed(sb, "Meu");
    const theirs = await seed(other, "Do outro");
    const before = await layout(sb, mine.projectId);
    const beforeTheirs = await layout(other, theirs.projectId);

    await expect(
      moveTaskToStage(sb, mine.task("a1"), theirs.stage("A"), [
        mine.task("a1"),
        theirs.task("a1"),
      ]),
    ).rejects.toThrow();

    expect(await layout(sb, mine.projectId)).toEqual(before);
    expect(await layout(other, theirs.projectId)).toEqual(beforeTheirs);
  });

  it("ids de fora da etapa na lista são ignorados (não mexem em outras tarefas)", async () => {
    const { projectId, stage, task } = await seed(sb, "Lista suja");
    const outsider = await seed(other, "Alheio");
    const beforeOutsider = await layout(other, outsider.projectId);

    await moveTaskToStage(sb, task("a1"), stage("B"), [
      outsider.task("a1"),
      task("a3"),
      task("a1"),
      task("b1"),
      task("b2"),
    ]);

    expect(await layout(sb, projectId)).toEqual({
      A: ["0:a2", "1:a3"],
      B: ["0:a1", "1:b1", "2:b2"],
    });
    expect(await layout(other, outsider.projectId)).toEqual(beforeOutsider);
  });
});
