import {
  closestCenter,
  pointerWithin,
  rectIntersection,
  type Announcements,
  type CollisionDetection,
} from "@dnd-kit/core";

/**
 * Configuração comum do arrastar de etapas e tarefas (lista do projeto e
 * revisão da quebra pela IA).
 */
export type DragData = { type: "stage" | "task"; label: string };

export const dragData = (item: { data: { current?: unknown } } | null) =>
  item?.data.current as DragData | undefined;

/**
 * Tarefas sobre tarefas primeiro (para soltar entre elas); se o ponteiro só
 * está sobre a etapa, a tarefa vai para o fim dela. Etapas só colidem com etapas.
 */
export const collisionDetection: CollisionDetection = (args) => {
  if (dragData(args.active)?.type === "stage") {
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (c) => dragData(c)?.type === "stage",
      ),
    });
  }
  const pointerHits = pointerWithin(args);
  const hits = pointerHits.length ? pointerHits : rectIntersection(args);
  const taskHits = hits.filter(
    (hit) => dragData(hit.data?.droppableContainer)?.type === "task",
  );
  if (taskHits.length) return taskHits;
  if (hits.length) return hits;
  return closestCenter(args);
};

export const announcements: Announcements = {
  onDragStart: ({ active }) => `Pegou ${dragData(active)?.label}.`,
  onDragOver: ({ active, over }) =>
    over
      ? `${dragData(active)?.label} sobre ${dragData(over)?.label}.`
      : `${dragData(active)?.label} fora de uma etapa.`,
  onDragEnd: ({ active, over }) =>
    over
      ? `${dragData(active)?.label} solta em ${dragData(over)?.label}.`
      : `${dragData(active)?.label} solta sem mudar de lugar.`,
  onDragCancel: ({ active }) =>
    `Movimento de ${dragData(active)?.label} cancelado.`,
};

export const screenReaderInstructions = {
  draggable:
    "Para mover, pressione espaço ou Enter. Use as setas para escolher o lugar e pressione espaço ou Enter de novo para soltar. Esc cancela.",
};

export const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);
