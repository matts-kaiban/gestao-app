import type { DomainStage, DomainTask } from "./types";

/** Ids das tarefas de cada etapa, na ordem mostrada (chave = id da etapa). */
export type Columns = Record<string, string[]>;

/** Leva `activeId` para a posição de `overId` na mesma lista (como o arrayMove). */
export function reorderIds(
  ids: readonly string[],
  activeId: string,
  overId: string,
): string[] {
  const from = ids.indexOf(activeId);
  const to = ids.indexOf(overId);
  if (from < 0 || to < 0 || from === to) return [...ids];
  const next = [...ids];
  next.splice(from, 1);
  next.splice(to, 0, activeId);
  return next;
}

/** Tarefas com etapa, agrupadas por etapa e ordenadas por posição. */
export function columnsFromTasks(
  stages: DomainStage[],
  tasks: DomainTask[],
): Columns {
  const columns: Columns = {};
  for (const s of stages) {
    columns[s.id] = tasks
      .filter((t) => t.stageId === s.id)
      .sort((a, b) => a.position - b.position)
      .map((t) => t.id);
  }
  return columns;
}

/** A etapa do id: ele mesmo, se for uma etapa, ou a etapa que contém a tarefa. */
export function findColumn(columns: Columns, id: string): string | null {
  if (Object.hasOwn(columns, id)) return id;
  return Object.keys(columns).find((key) => columns[key].includes(id)) ?? null;
}

/**
 * Tira a tarefa da etapa atual e a põe em outra: na posição de `overId` (ou
 * logo depois, com `placeAfter`) ou no fim, se `overId` for a própria etapa.
 * Na mesma etapa, ou com ids desconhecidos, devolve `columns` sem mudar.
 */
export function moveAcross(
  columns: Columns,
  activeId: string,
  overId: string,
  placeAfter = false,
): Columns {
  const from = findColumn(columns, activeId);
  const to = findColumn(columns, overId);
  if (!from || !to || from === to) return columns;
  const target = columns[to].filter((id) => id !== activeId);
  const overIndex = target.indexOf(overId);
  const index =
    overIndex < 0 ? target.length : overIndex + (placeAfter ? 1 : 0);
  target.splice(index, 0, activeId);
  return {
    ...columns,
    [from]: columns[from].filter((id) => id !== activeId),
    [to]: target,
  };
}

/** Aplica a ordem: etapa e posição (= índice) de cada tarefa listada. */
export function applyColumns(
  tasks: DomainTask[],
  columns: Columns,
): DomainTask[] {
  const placed = new Map<string, { stageId: string; position: number }>();
  for (const [stageId, ids] of Object.entries(columns)) {
    ids.forEach((id, position) => placed.set(id, { stageId, position }));
  }
  return tasks.map((t) => {
    const p = placed.get(t.id);
    return p ? { ...t, ...p } : t;
  });
}

/** Etapas na ordem dos ids, com `position` = índice. */
export function applyStageOrder(
  stages: DomainStage[],
  orderedIds: string[],
): DomainStage[] {
  return orderedIds.flatMap((id, position) => {
    const s = stages.find((stage) => stage.id === id);
    return s ? [{ ...s, position }] : [];
  });
}
