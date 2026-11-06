/**
 * pnpm theme --seed "#7c3aed"
 *
 * Gera as cores do M3 (Tonal Spot, claro e escuro) e as cores dos pesos a partir
 * da semente, e reescreve só o bloco @generated:colors de styles/m3-tokens.css.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import {
  DEFAULT_SEED,
  M3_COLOR_ROLES,
  WEIGHT_COLORS,
  buildCustomColor,
  buildScheme,
  type CustomColorGroup,
  type M3Scheme,
} from "../lib/design/theme";

const TOKENS_FILE = path.resolve(
  import.meta.dirname,
  "../styles/m3-tokens.css",
);
const START = "/* @generated:colors:start */";
const END = "/* @generated:colors:end */";

function declarations(
  scheme: M3Scheme,
  weights: Record<string, CustomColorGroup>,
  indent: string,
) {
  const lines = M3_COLOR_ROLES.map(
    (role) => `${indent}--md-sys-color-${role}: ${scheme[role]};`,
  );
  for (const [name, group] of Object.entries(weights)) {
    lines.push(
      `${indent}--md-extended-color-${name}-color: ${group.color};`,
      `${indent}--md-extended-color-${name}-on-color: ${group.onColor};`,
      `${indent}--md-extended-color-${name}-color-container: ${group.container};`,
      `${indent}--md-extended-color-${name}-on-color-container: ${group.onContainer};`,
    );
  }
  return lines.join("\n");
}

function renderColorBlock(seed: string): string {
  const scheme = buildScheme(seed);
  const weights = Object.fromEntries(
    Object.entries(WEIGHT_COLORS).map(([name, color]) => [
      name,
      buildCustomColor(seed, color),
    ]),
  );
  const pick = (mode: "light" | "dark") =>
    Object.fromEntries(
      Object.entries(weights).map(([name, g]) => [name, g[mode]]),
    );

  return [
    START,
    `/* Semente: ${seed} · esquema Tonal Spot · pesos: ${Object.entries(
      WEIGHT_COLORS,
    )
      .map(([n, c]) => `${n} ${c}`)
      .join(", ")} */`,
    ":root {",
    declarations(scheme.light, pick("light"), "  "),
    "}",
    "",
    "@media (prefers-color-scheme: dark) {",
    "  :root {",
    declarations(scheme.dark, pick("dark"), "    "),
    "  }",
    "}",
    END,
  ].join("\n");
}

function main() {
  const { values } = parseArgs({
    options: { seed: { type: "string", default: DEFAULT_SEED } },
  });
  const seed = values.seed.trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(seed)) {
    console.error(`Semente inválida: "${values.seed}". Use o formato #rrggbb.`);
    process.exit(1);
  }

  const css = readFileSync(TOKENS_FILE, "utf8");
  const start = css.indexOf(START);
  const end = css.indexOf(END);
  if (start === -1 || end === -1 || end < start) {
    console.error(
      `Marcadores ${START} / ${END} não encontrados em ${TOKENS_FILE}.`,
    );
    process.exit(1);
  }

  const next =
    css.slice(0, start) + renderColorBlock(seed) + css.slice(end + END.length);
  writeFileSync(TOKENS_FILE, next, "utf8");
  console.log(`Tema gerado com a semente ${seed} em styles/m3-tokens.css`);
}

main();
