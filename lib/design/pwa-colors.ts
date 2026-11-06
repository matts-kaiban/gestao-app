import { readFileSync } from "node:fs";
import path from "node:path";

export type PwaColors = { primary: string; onPrimary: string; surface: string };

/**
 * Lê as cores do tema claro do primeiro bloco `:root` de styles/m3-tokens.css
 * (o gerado por `pnpm theme`). Manifesto e ícones usam o mesmo arquivo, então
 * trocar a semente do tema atualiza tudo sem digitar cor nenhuma.
 */
export function parsePwaColors(css: string): PwaColors {
  const root = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  const read = (role: string): string => {
    const value = new RegExp(`--md-sys-color-${role}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(
      root,
    )?.[1];
    if (!value) throw new Error(`Cor --md-sys-color-${role} não encontrada`);
    return value;
  };
  return {
    primary: read("primary"),
    onPrimary: read("on-primary"),
    surface: read("surface"),
  };
}

export function loadPwaColors(): PwaColors {
  const file = path.join(process.cwd(), "styles", "m3-tokens.css");
  return parsePwaColors(readFileSync(file, "utf8"));
}
