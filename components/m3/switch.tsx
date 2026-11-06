"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "@/lib/utils";

type SwitchProps = Omit<SwitchPrimitive.Root.Props, "className"> & {
  className?: string;
};

// M3 switch: trilho de 52×32 com cantos totalmente arredondados. Desligado:
// surface-container-highest com contorno outline e alça de 16px em outline.
// Ligado: trilho primary e alça de 24px em on-primary.
export function Switch({ className, ...props }: SwitchProps) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "group relative inline-flex h-8 w-13 shrink-0 cursor-pointer items-center rounded-m3-full border-2 border-outline bg-surface-container-highest",
        "transition-colors duration-(--md-sys-motion-duration-short4) ease-standard",
        "data-checked:border-primary data-checked:bg-primary",
        "data-disabled:pointer-events-none data-disabled:opacity-38",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "state-layer ml-1.5 block size-4 rounded-m3-full bg-outline",
          "transition-[margin,width,height,background-color] duration-(--md-sys-motion-duration-short4) ease-standard",
          "group-data-checked:ml-5.5 group-data-checked:size-6 group-data-checked:bg-on-primary",
        )}
      />
    </SwitchPrimitive.Root>
  );
}
