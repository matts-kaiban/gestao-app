import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/design/contrast";
import {
  M3_COLOR_ROLES,
  buildCustomColor,
  buildScheme,
} from "@/lib/design/theme";

const HEX = /^#[0-9a-f]{6}$/;
const SEED = "#7c3aed";

describe("contrastRatio", () => {
  it("preto e branco dão 21:1 e cor igual dá 1:1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#7c3aed", "#7c3aed")).toBeCloseTo(1, 5);
  });
});

describe("buildScheme", () => {
  it("gera papéis claro e escuro a partir da semente", () => {
    const scheme = buildScheme(SEED);
    expect(M3_COLOR_ROLES).toHaveLength(30);
    for (const mode of [scheme.light, scheme.dark]) {
      expect(Object.keys(mode).sort()).toEqual([...M3_COLOR_ROLES].sort());
      for (const role of M3_COLOR_ROLES) {
        expect(mode[role], role).toMatch(HEX);
      }
    }
    expect(scheme.light.primary).not.toBe(scheme.dark.primary);
  });

  it("contraste mínimo 4.5:1", () => {
    const scheme = buildScheme(SEED);
    const pairs = [
      ["primary", "on-primary"],
      ["surface", "on-surface"],
      ["primary-container", "on-primary-container"],
    ] as const;
    for (const [modeName, mode] of Object.entries(scheme)) {
      for (const [bg, fg] of pairs) {
        expect(
          contrastRatio(mode[bg], mode[fg]),
          `${modeName}: ${bg}/${fg}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("buildCustomColor", () => {
  it("cores dos pesos harmonizadas e legíveis", () => {
    for (const weightColor of ["#16a34a", "#d97706", "#dc2626"]) {
      const custom = buildCustomColor(SEED, weightColor);
      for (const [modeName, group] of Object.entries(custom)) {
        for (const value of Object.values(group)) expect(value).toMatch(HEX);
        expect(
          contrastRatio(group.container, group.onContainer),
          `${weightColor} ${modeName}`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(group.color, group.onColor),
          `${weightColor} ${modeName} color/onColor`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("harmoniza o tom em direção à semente", () => {
    const harmonized = buildCustomColor(SEED, "#16a34a");
    const raw = buildCustomColor("#16a34a", "#16a34a");
    expect(harmonized.light.color).not.toBe(raw.light.color);
  });
});
