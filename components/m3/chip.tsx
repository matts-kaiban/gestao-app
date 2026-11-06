import type * as React from "react";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/lib/design/icons";
import { cn } from "@/lib/utils";

type ChipProps = Omit<React.ComponentProps<"button">, "children"> & {
  variant: "assist" | "filter" | "input";
  children: React.ReactNode;
  /** Filter chip: marcado. Input chip: em destaque. */
  selected?: boolean;
  icon?: IconName;
  /** Input chip: mostra o botão de remover. */
  onRemove?: () => void;
  removeLabel?: string;
};

// M3 chips: 32px, cantos small (8px), label-large, contorno outline-variant.
// Filter selecionado: secondary-container com check; input chip: botão de remover à direita.
const base =
  "inline-flex h-8 shrink-0 items-center gap-2 rounded-m3-sm border text-label-l whitespace-nowrap transition-colors duration-(--md-sys-motion-duration-short4) ease-standard";

const states = (selected: boolean) =>
  selected
    ? "border-transparent bg-secondary-container text-on-secondary-container"
    : "border-outline-variant text-on-surface-variant";

const disabledClass =
  "disabled:pointer-events-none disabled:border-on-surface/12 disabled:bg-transparent disabled:text-on-surface/38 disabled:[&_[data-icon]]:text-on-surface/38";

export function Chip({
  variant,
  children,
  selected = false,
  icon,
  onRemove,
  removeLabel,
  className,
  type = "button",
  disabled,
  ...props
}: ChipProps) {
  if (variant === "input") {
    return (
      <span
        data-variant="input"
        data-selected={selected}
        aria-disabled={disabled || undefined}
        className={cn(
          base,
          states(selected),
          "pr-1 pl-3",
          disabled &&
            "pointer-events-none border-on-surface/12 bg-transparent text-on-surface/38",
          className,
        )}
      >
        {icon && <Icon name={icon} size={20} />}
        <span>{children}</span>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            aria-label={
              removeLabel ??
              `Remover ${typeof children === "string" ? children : ""}`.trim()
            }
            className="state-layer flex size-6 cursor-pointer items-center justify-center rounded-m3-full"
          >
            <Icon name="close" size={20} />
          </button>
        )}
      </span>
    );
  }

  const leading = variant === "filter" && selected ? "check" : icon;
  return (
    <button
      type={type}
      data-variant={variant}
      aria-pressed={variant === "filter" ? selected : undefined}
      disabled={disabled}
      className={cn(
        "state-layer cursor-pointer",
        base,
        variant === "assist"
          ? "border-outline-variant text-on-surface"
          : states(selected),
        leading ? "pr-4 pl-2" : "px-4",
        disabledClass,
        className,
      )}
      {...props}
    >
      {leading && (
        <Icon
          name={leading}
          size={20}
          className={variant === "assist" ? "text-primary" : undefined}
        />
      )}
      {children}
    </button>
  );
}
