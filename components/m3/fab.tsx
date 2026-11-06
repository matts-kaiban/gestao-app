import type * as React from "react";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/lib/design/icons";
import { cn } from "@/lib/utils";

type FabProps = Omit<React.ComponentProps<"button">, "children"> & {
  icon: IconName;
  /** Nome acessível; com `extended`, também aparece ao lado do ícone. */
  label: string;
  extended?: boolean;
};

// M3 FAB: 56px, cantos large (16px), primary-container, elevação nível 3 (4 no hover).
// Extended FAB: mesma altura, com o rótulo em label-large.
export function Fab({
  icon,
  label,
  extended = false,
  className,
  type = "button",
  ...props
}: FabProps) {
  return (
    <button
      type={type}
      aria-label={extended ? undefined : label}
      className={cn(
        "state-layer inline-flex h-14 shrink-0 cursor-pointer items-center justify-center gap-3 rounded-m3-lg bg-primary-container text-on-primary-container shadow-elevation-3 hover:shadow-elevation-4",
        "transition-shadow duration-(--md-sys-motion-duration-short4) ease-standard",
        "disabled:pointer-events-none disabled:bg-on-surface/12 disabled:text-on-surface/38 disabled:shadow-elevation-0",
        extended ? "pr-5 pl-4 text-label-l" : "w-14",
        className,
      )}
      {...props}
    >
      <Icon name={icon} />
      {extended && <span>{label}</span>}
    </button>
  );
}
