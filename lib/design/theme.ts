import {
  DynamicScheme,
  Hct,
  SchemeTonalSpot,
  argbFromHex,
  customColor,
  hexFromArgb,
  type ColorGroup,
} from "@material/material-color-utilities";

export const DEFAULT_SEED = "#7c3aed";

/** Cores dos pesos (leve, média, pesada), harmonizadas com a semente. */
export const WEIGHT_COLORS = {
  leve: "#16a34a",
  media: "#d97706",
  pesada: "#dc2626",
} as const;

export const M3_COLOR_ROLES = [
  "primary",
  "on-primary",
  "primary-container",
  "on-primary-container",
  "secondary",
  "on-secondary",
  "secondary-container",
  "on-secondary-container",
  "tertiary",
  "on-tertiary",
  "tertiary-container",
  "on-tertiary-container",
  "error",
  "on-error",
  "error-container",
  "on-error-container",
  "surface",
  "on-surface",
  "surface-variant",
  "on-surface-variant",
  "surface-container-lowest",
  "surface-container-low",
  "surface-container",
  "surface-container-high",
  "surface-container-highest",
  "outline",
  "outline-variant",
  "inverse-surface",
  "inverse-on-surface",
  "inverse-primary",
] as const;

export type M3ColorRole = (typeof M3_COLOR_ROLES)[number];
export type M3Scheme = Record<M3ColorRole, string>;

export type CustomColorGroup = {
  color: string;
  onColor: string;
  container: string;
  onContainer: string;
};

/** Nível de contraste do esquema (0 = padrão do M3). */
const CONTRAST_LEVEL = 0;

const toCamel = (role: string) =>
  role.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());

function schemeToRoles(scheme: DynamicScheme): M3Scheme {
  const roles = {} as M3Scheme;
  for (const role of M3_COLOR_ROLES) {
    const argb = scheme[toCamel(role) as keyof DynamicScheme] as number;
    roles[role] = hexFromArgb(argb);
  }
  return roles;
}

/** Esquema Tonal Spot (claro e escuro) a partir de uma cor semente. */
export function buildScheme(seed: string): { light: M3Scheme; dark: M3Scheme } {
  const source = Hct.fromInt(argbFromHex(seed));
  return {
    light: schemeToRoles(new SchemeTonalSpot(source, false, CONTRAST_LEVEL)),
    dark: schemeToRoles(new SchemeTonalSpot(source, true, CONTRAST_LEVEL)),
  };
}

function toGroup(group: ColorGroup): CustomColorGroup {
  return {
    color: hexFromArgb(group.color),
    onColor: hexFromArgb(group.onColor),
    container: hexFromArgb(group.colorContainer),
    onContainer: hexFromArgb(group.onColorContainer),
  };
}

/**
 * Cor customizada (papéis color/on-color/container/on-container), com o matiz
 * harmonizado em direção à semente (`blend: true` do Material Color Utilities).
 */
export function buildCustomColor(
  seed: string,
  color: string,
): { light: CustomColorGroup; dark: CustomColorGroup } {
  const group = customColor(argbFromHex(seed), {
    name: "custom",
    value: argbFromHex(color),
    blend: true,
  });
  return { light: toGroup(group.light), dark: toGroup(group.dark) };
}
