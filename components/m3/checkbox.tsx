"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

type CheckboxProps = Omit<CheckboxPrimitive.Root.Props, "className"> & {
  className?: string;
};

// M3 checkbox: caixa de 18px com contorno de 2px em on-surface-variant; marcada,
// fica em primary com o check em on-primary. Área de toque e camada de estado de 40px.
export function Checkbox({ className, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        "group state-layer inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-m3-full text-on-surface-variant data-checked:text-primary",
        "data-disabled:pointer-events-none data-disabled:text-on-surface/38",
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "flex size-4.5 items-center justify-center rounded-m3-xs border-2 border-on-surface-variant",
          "transition-colors duration-(--md-sys-motion-duration-short2) ease-standard",
          "group-data-checked:border-primary group-data-checked:bg-primary group-data-checked:text-on-primary",
          "group-data-disabled:border-on-surface/38 group-data-disabled:group-data-checked:bg-on-surface/38",
        )}
      >
        <CheckboxPrimitive.Indicator className="flex items-center justify-center">
          <Icon name="check" size={20} />
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  );
}
