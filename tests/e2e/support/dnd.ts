import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Arrastar pelo teclado com o dnd-kit, sem corrida.
 *
 * O dnd-kit só ouve as setas depois de o arrastar começar e só solta sobre o
 * alvo já calculado e renderizado. Sob carga, apertar a seta ou o espaço cedo
 * demais perdia o movimento. A região aria-live do próprio dnd-kit anuncia cada
 * passo ("<item> sobre <alvo>."); esperamos esse aviso em vez de dormir.
 * O texto exato do aviso pode mudar: só dependemos da região
 * (`DndLiveRegion-*`), da palavra "sobre" e do nome do alvo.
 */
const liveRegion = (page: Page) => page.locator('[id^="DndLiveRegion"]');

function overPattern(target: string | RegExp): RegExp {
  const source =
    typeof target === "string"
      ? target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      : target.source;
  return new RegExp(`sobre\\s.*${source}`, "i");
}

/**
 * Espaço pega o item e espera o arrastar começar e o primeiro aviso. Com
 * `over`, espera o aviso de que o item está sobre esse alvo (normalmente ele
 * mesmo); sem `over`, qualquer aviso serve.
 */
export async function pickUp(
  page: Page,
  handle: Locator,
  over?: string | RegExp,
) {
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(page.locator("[data-dragging]")).toHaveCount(1);
  await expect(liveRegion(page)).toContainText(
    over === undefined ? /\S/ : overPattern(over),
  );
  await settled(page);
}

/**
 * Espera o item arrastado parar de se mexer (posição igual por 5 quadros
 * seguidos). O dnd-kit remede os alvos depois do relayout; apertar a próxima
 * tecla antes disso usa medidas velhas. Serve quando o aviso não muda (ex.:
 * no kanban o item troca de coluna e continua "sobre ele mesmo").
 */
export async function settled(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let last = "";
        let stable = 0;
        const tick = () => {
          const el = document.querySelector("[data-dragging]");
          const r = el?.getBoundingClientRect();
          const key = r ? `${r.x},${r.y},${r.width},${r.height}` : "";
          stable = key === last ? stable + 1 : 0;
          last = key;
          if (stable >= 5) resolve();
          else requestAnimationFrame(tick);
        };
        tick();
      }),
  );
}

/**
 * Aperta a seta e espera o item assentar. Com `over`, espera também o aviso de
 * que o item está sobre esse alvo.
 */
export async function moveOver(
  page: Page,
  arrow: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight",
  over?: string | RegExp,
) {
  await page.keyboard.press(arrow);
  if (over !== undefined)
    await expect(liveRegion(page)).toContainText(overPattern(over));
  await settled(page);
}

/** Espaço solta o item e espera o arrastar terminar. */
export async function drop(page: Page) {
  await page.keyboard.press("Space");
  await expect(page.locator("[data-dragging]")).toHaveCount(0);
}

/** Pega, passa por cada alvo na ordem e solta. */
export async function moveByKeyboard(
  page: Page,
  handle: Locator,
  arrow: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight",
  ...overs: (string | RegExp)[]
) {
  await pickUp(page, handle);
  for (const over of overs) await moveOver(page, arrow, over);
  await drop(page);
}
