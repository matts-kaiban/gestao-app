"use client";

import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/lib/design/icons";
import { cn } from "@/lib/utils";

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  icon?: IconName;
};

type SegmentedButtonProps<T extends string> = {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  "aria-label"?: string;
  disabled?: boolean;
  className?: string;
};

// M3 segmented button (seleção única): 40px, contorno outline, pontas totalmente
// arredondadas; o segmento selecionado fica em secondary-container com ícone de check.
export function SegmentedButton<T extends string>({
  options,
  value,
  onChange,
  "aria-label": ariaLabel,
  disabled = false,
  className,
}: SegmentedButtonProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "inline-grid h-10 w-fit max-w-full auto-cols-fr grid-flow-col",
        className,
      )}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "state-layer inline-flex min-w-0 cursor-pointer items-center justify-center gap-2 border border-outline px-3 text-label-l whitespace-nowrap sm:px-4",
              "transition-colors duration-(--md-sys-motion-duration-short4) ease-standard",
              index === 0 ? "rounded-l-m3-full" : "-ml-px",
              index === options.length - 1 && "rounded-r-m3-full",
              selected
                ? "bg-secondary-container text-on-secondary-container"
                : "text-on-surface",
              "disabled:pointer-events-none disabled:border-on-surface/12 disabled:bg-transparent disabled:text-on-surface/38",
            )}
          >
            {selected ? (
              <Icon name="check" size={20} />
            ) : (
              option.icon && <Icon name={option.icon} size={20} />
            )}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
