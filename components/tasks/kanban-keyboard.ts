import type { KeyboardCoordinateGetter } from "@dnd-kit/core";
import { KANBAN_COLUMNS } from "@/lib/domain/kanban";

/**
 * Teclado no kanban: setas esquerda/cima levam o card para a coluna anterior e
 * direita/baixo para a seguinte (o kanban vira uma pilha em telas estreitas).
 * O `sortableKeyboardCoordinates` não serve aqui: a própria coluna do card conta
 * como "à esquerda" dele e o impede de voltar.
 */
export const kanbanKeyboardCoordinates: KeyboardCoordinateGetter = (
  event,
  { context: { active, collisionRect, droppableRects } },
) => {
  const step =
    event.code === "ArrowRight" || event.code === "ArrowDown"
      ? 1
      : event.code === "ArrowLeft" || event.code === "ArrowUp"
        ? -1
        : 0;
  if (step === 0) return undefined;
  event.preventDefault();
  if (!active || !collisionRect) return undefined;

  const rects = KANBAN_COLUMNS.flatMap(({ status }) => {
    const rect = droppableRects.get(status);
    return rect ? [rect] : [];
  });
  if (rects.length === 0) return undefined;

  const centerX = collisionRect.left + collisionRect.width / 2;
  const centerY = collisionRect.top + collisionRect.height / 2;
  const distance = (r: (typeof rects)[number]) =>
    Math.hypot(r.left + r.width / 2 - centerX, r.top + r.height / 2 - centerY);
  const current = rects.reduce(
    (best, r, i) => (distance(r) < distance(rects[best]) ? i : best),
    0,
  );
  const next = current + step;
  if (next < 0 || next >= rects.length) return undefined;

  const from = rects[current];
  const to = rects[next];
  const room = Math.max(0, to.height - collisionRect.height);
  return {
    x: to.left + (collisionRect.left - from.left),
    y: to.top + Math.min(Math.max(0, collisionRect.top - from.top), room),
  };
};
