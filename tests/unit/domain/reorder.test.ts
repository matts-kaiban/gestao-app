import { describe, expect, it } from "vitest";
import { sortProjectsByOrder } from "@/lib/data/workspace";
import {
  applyColumns,
  applyStageOrder,
  columnsFromTasks,
  findColumn,
  moveAcross,
  reorderIds,
} from "@/lib/domain/reorder";
import type { DomainStage, DomainTask } from "@/lib/domain/types";

const stage = (id: string, position: number): DomainStage => ({
  id,
  projectId: "p",
  name: id,
  position,
});

const task = (
  id: string,
  stageId: string | null,
  position: number,
): DomainTask => ({
  id,
  projectId: "p",
  stageId,
  title: id,
  weight: 1,
  status: "todo",
  position,
  dueDate: null,
  recurrence: null,
  completedAt: null,
});

describe("reorderIds", () => {
  it("leva o item para a posição do alvo (para baixo e para cima)", () => {
    expect(reorderIds(["a", "b", "c", "d"], "a", "c")).toEqual([
      "b",
      "c",
      "a",
      "d",
    ]);
    expect(reorderIds(["a", "b", "c", "d"], "d", "b")).toEqual([
      "a",
      "d",
      "b",
      "c",
    ]);
  });

  it("devolve a mesma ordem se o alvo é o próprio item ou não existe", () => {
    expect(reorderIds(["a", "b"], "a", "a")).toEqual(["a", "b"]);
    expect(reorderIds(["a", "b"], "a", "x")).toEqual(["a", "b"]);
    expect(reorderIds(["a", "b"], "x", "a")).toEqual(["a", "b"]);
  });
});

describe("columnsFromTasks / findColumn", () => {
  const stages = [stage("s2", 1), stage("s1", 0)];
  const tasks = [
    task("t3", "s1", 2),
    task("t1", "s1", 0),
    task("t9", "s2", 0),
    task("solta", null, 0),
  ];

  it("agrupa por etapa na ordem de posição e inclui etapas vazias", () => {
    expect(columnsFromTasks([...stages, stage("vazia", 2)], tasks)).toEqual({
      s1: ["t1", "t3"],
      s2: ["t9"],
      vazia: [],
    });
  });

  it("acha a coluna de uma tarefa ou da própria etapa", () => {
    const columns = columnsFromTasks(stages, tasks);
    expect(findColumn(columns, "t3")).toBe("s1");
    expect(findColumn(columns, "s2")).toBe("s2");
    expect(findColumn(columns, "solta")).toBeNull();
  });
});

describe("moveAcross", () => {
  const columns = { s1: ["a", "b"], s2: ["c", "d"], s3: [] };

  it("põe a tarefa na posição da tarefa alvo de outra etapa", () => {
    expect(moveAcross(columns, "a", "d")).toEqual({
      s1: ["b"],
      s2: ["c", "a", "d"],
      s3: [],
    });
  });

  it("solta sobre a etapa (vazia ou não) = vai para o fim", () => {
    expect(moveAcross(columns, "a", "s3")).toEqual({
      s1: ["b"],
      s2: ["c", "d"],
      s3: ["a"],
    });
    expect(moveAcross(columns, "b", "s2").s2).toEqual(["c", "d", "b"]);
  });

  it("depois do alvo quando pedido", () => {
    expect(moveAcross(columns, "a", "c", true).s2).toEqual(["c", "a", "d"]);
  });

  it("não muda nada na mesma etapa ou com ids desconhecidos", () => {
    expect(moveAcross(columns, "a", "b")).toBe(columns);
    expect(moveAcross(columns, "x", "c")).toBe(columns);
  });
});

describe("applyColumns / applyStageOrder", () => {
  it("grava etapa e posição (índice) das tarefas listadas e mantém as outras", () => {
    const tasks = [task("a", "s1", 0), task("b", "s1", 1), task("z", null, 5)];
    const next = applyColumns(tasks, { s1: ["b"], s2: ["a"] });
    expect(next.find((t) => t.id === "a")).toMatchObject({
      stageId: "s2",
      position: 0,
    });
    expect(next.find((t) => t.id === "b")).toMatchObject({
      stageId: "s1",
      position: 0,
    });
    expect(next.find((t) => t.id === "z")).toBe(tasks[2]);
  });

  it("reordena etapas pela lista de ids", () => {
    const next = applyStageOrder(
      [stage("a", 0), stage("b", 1), stage("c", 2)],
      ["c", "a", "b"],
    );
    expect(next.map((s) => [s.id, s.position])).toEqual([
      ["c", 0],
      ["a", 1],
      ["b", 2],
    ]);
  });
});

describe("sortProjectsByOrder", () => {
  it("ordena os projetos pela lista de ids e mantém os novos no fim", () => {
    const projects = [
      { id: "p1", name: "Gestão App" },
      { id: "p2", name: "Portfolio" },
      { id: "p3", name: "IA" },
      { id: "p4", name: "Novo" },
    ];
    const sorted = sortProjectsByOrder(projects, ["p3", "p1", "p2"]);
    expect(sorted.map((p) => p.id)).toEqual(["p3", "p1", "p2", "p4"]);
  });

  it("mantém a ordem original quando a lista de ordem está vazia", () => {
    const projects = [{ id: "p1" }, { id: "p2" }];
    expect(sortProjectsByOrder(projects, []).map((p) => p.id)).toEqual([
      "p1",
      "p2",
    ]);
  });
});
