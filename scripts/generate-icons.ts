/**
 * pnpm icons
 *
 * Gera os ícones do app (public/icons/*.png) com o sharp: o glifo task_alt do
 * Material Symbols (pacote @material-symbols/svg-400) em on-primary, centrado
 * sobre a cor primária do tema (styles/m3-tokens.css). Nada é desenhado à mão.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import sharp from "sharp";
import { loadPwaColors } from "../lib/design/pwa-colors";

const require = createRequire(import.meta.url);
const GLYPH_FILE = path.join(
  path.dirname(require.resolve("@material-symbols/svg-400/package.json")),
  "outlined",
  "task_alt.svg",
);
const OUT_DIR = path.resolve(import.meta.dirname, "../public/icons");

// Zona segura do maskable: círculo de 80% da largura. O glifo ocupa 56%,
// então fica dentro dela mesmo quando o sistema recorta o ícone.
const GLYPH_RATIO = 0.56;

const ICONS = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "icon-maskable-512.png", size: 512 },
  { file: "apple-touch-icon.png", size: 180 },
];

function glyphPath(): string {
  const svg = readFileSync(GLYPH_FILE, "utf8");
  const d = /<path d="([^"]+)"/.exec(svg)?.[1];
  if (!d) throw new Error(`Sem <path> em ${GLYPH_FILE}`);
  return d;
}

function iconSvg(size: number, d: string): string {
  const { primary, onPrimary } = loadPwaColors();
  const glyph = size * GLYPH_RATIO;
  const offset = (size - glyph) / 2;
  // O SVG aninhado encaixa o viewBox do Material Symbols (0 -960 960 960).
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${primary}"/>
  <svg x="${offset}" y="${offset}" width="${glyph}" height="${glyph}" viewBox="0 -960 960 960">
    <path d="${d}" fill="${onPrimary}"/>
  </svg>
</svg>`;
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const d = glyphPath();
  for (const { file, size } of ICONS) {
    await sharp(Buffer.from(iconSvg(size, d)))
      .png()
      .toFile(path.join(OUT_DIR, file));
    console.log(`public/icons/${file} (${size}x${size})`);
  }
}

void main();
