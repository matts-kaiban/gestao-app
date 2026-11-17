"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

type CheckboxProps = Omit<CheckboxPrimitive.Root.Props, "className"> & {
  className?: string;
};

// Checkbox redondo do visual do app (Figma "Gestão App"): círculo de 22px branco
// com borda #e2e5de; marcado, fica verde-claro (#e6f4ea) com o check verde
// (#35815a). Área de toque de 40px. Cores fixas para não escurecer no modo escuro.
export function Checkbox({ className, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        "group inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none",
        "focus-visible:outline-2 focus-visible:outline-offset-[-6px] focus-visible:outline-[#171916]",
        "data-disabled:pointer-events-none data-disabled:opacity-40",
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "flex size-5.5 items-center justify-center rounded-full border border-[#e2e5de] bg-white text-[#35815a]",
          "transition-colors duration-150 ease-out group-hover:border-[#c9cec3]",
          "group-data-checked:border-[#e6f4ea] group-data-checked:bg-[#e6f4ea]",
        )}
      >
        <CheckboxPrimitive.Indicator className="flex items-center justify-center">
          <Icon name="check" size={20} className="text-[16px]! font-semibold" />
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  );
}
