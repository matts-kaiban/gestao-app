import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * `tags.color` é texto livre no banco. Nomes de cor do tema viram classes de
 * token; um valor hexadecimal vindo dos dados vira só uma variável CSS no
 * quadradinho (nunca entra em nome de classe); qualquer outra coisa fica sem cor.
 */
const TOKEN_SWATCHES: Record<string, string> = {
  primary: "bg-primary",
  secondary: "bg-secondary",
  tertiary: "bg-tertiary",
  error: "bg-error",
  leve: "bg-leve",
  media: "bg-media",
  pesada: "bg-pesada",
  outline: "bg-outline",
};

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function tagSwatch(color: string | null): {
  className?: string;
  style?: CSSProperties;
} {
  if (!color) return {};
  const key = color.trim().toLowerCase();
  if (Object.hasOwn(TOKEN_SWATCHES, key))
    return { className: TOKEN_SWATCHES[key] };
  if (HEX_COLOR.test(key))
    return {
      className: "bg-(--tag-color)",
      style: { "--tag-color": key } as CSSProperties,
    };
  return {};
}

type TagLabelProps = {
  name: string;
  color: string | null;
  className?: string;
};

/** Etiqueta da tarefa: quadradinho da cor + nome (estático, não clicável). */
export function TagLabel({ name, color, className }: TagLabelProps) {
  const swatch = tagSwatch(color);
  return (
    <span
      data-slot="tag"
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1.5 rounded-m3-sm border border-outline-variant px-2 text-label-m text-on-surface-variant",
        className,
      )}
    >
      {swatch.className && (
        <span
          aria-hidden="true"
          style={swatch.style}
          className={cn("size-2 shrink-0 rounded-m3-full", swatch.className)}
        />
      )}
      <span className="truncate">{name}</span>
    </span>
  );
}
