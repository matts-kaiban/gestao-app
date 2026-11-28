/**
 * pnpm icons
 *
 * Gera os ícones do app (public/icons/*.png e app/favicon.ico) com o sharp: o
 * símbolo oficial do trequi (docs/marca/simbolo/trequi-simbolo-cor.svg),
 * centrado sobre o fundo do ícone do app (docs/marca/simbolo/trequi-icone-app.svg).
 * Nada é desenhado à mão: as formas vêm dos arquivos da marca.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const SYMBOL_FILE = path.join(ROOT, "docs/marca/simbolo/trequi-simbolo-cor.svg");
const APP_ICON_FILE = path.join(ROOT, "docs/marca/simbolo/trequi-icone-app.svg");
const OUT_DIR = path.join(ROOT, "public/icons");
const FAVICON_FILE = path.join(ROOT, "app/favicon.ico");

// Zona segura do maskable: círculo de 80% da largura. O símbolo ocupa 56% da
// largura (e ~37% da altura), então fica dentro dela mesmo com o recorte.
const SYMBOL_RATIO = 0.56;
// No favicon, o símbolo ocupa mais espaço para continuar legível em 16–32px.
const FAVICON_SYMBOL_RATIO = 0.8;

const ICONS = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "icon-maskable-512.png", size: 512 },
  { file: "apple-touch-icon.png", size: 180 },
];
const FAVICON_SIZES = [16, 32, 48];

function readSymbol() {
  const svg = readFileSync(SYMBOL_FILE, "utf8");
  const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1];
  const body = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(svg)?.[1];
  if (!viewBox || !body) throw new Error(`SVG inesperado em ${SYMBOL_FILE}`);
  const [, , width, height] = viewBox.split(/\s+/).map(Number);
  return { viewBox, width, height, body };
}

function backgroundColor(): string {
  const svg = readFileSync(APP_ICON_FILE, "utf8");
  const fill = /<rect[^>]*fill="(#[0-9a-fA-F]{3,8})"/.exec(svg)?.[1];
  if (!fill) throw new Error(`Sem cor de fundo em ${APP_ICON_FILE}`);
  return fill;
}

function iconSvg(size: number, ratio: number, rounded: boolean): string {
  const symbol = readSymbol();
  const w = size * ratio;
  const h = (w * symbol.height) / symbol.width;
  const x = (size - w) / 2;
  const y = (size - h) / 2;
  // Mesmo raio do ícone do app (228/1024) quando o arquivo leva cantos próprios.
  const rx = rounded ? (size * 228) / 1024 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${rx}" fill="${backgroundColor()}"/>
  <svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${symbol.viewBox}">${symbol.body}</svg>
</svg>`;
}

/** ICO com PNGs embutidos (formato aceito pelos navegadores atuais). */
function packIco(pngs: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries: Buffer[] = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  for (const { file, size } of ICONS) {
    await sharp(Buffer.from(iconSvg(size, SYMBOL_RATIO, false)))
      .png()
      .toFile(path.join(OUT_DIR, file));
    console.log(`public/icons/${file} (${size}x${size})`);
  }
  const pngs = await Promise.all(
    FAVICON_SIZES.map(async (size) => ({
      size,
      data: await sharp(Buffer.from(iconSvg(size, FAVICON_SYMBOL_RATIO, true)))
        .png()
        .toBuffer(),
    })),
  );
  writeFileSync(FAVICON_FILE, packIco(pngs));
  console.log(`app/favicon.ico (${FAVICON_SIZES.join(", ")})`);
}

void main();
