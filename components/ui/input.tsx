import type * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "@/lib/utils";

// M3 outlined text field: 56px de altura, cantos extra-small (4px), contorno outline
// (on-surface no hover, primary com 2px no foco, error se aria-invalid), body-large.
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-14 w-full min-w-0 rounded-m3-xs border border-outline bg-transparent px-4 text-body-l text-on-surface caret-primary outline-none",
        "transition-[border-color,box-shadow] duration-(--md-sys-motion-duration-short2) ease-standard",
        "placeholder:text-on-surface-variant hover:border-on-surface",
        "focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset",
        "aria-invalid:border-error aria-invalid:caret-error aria-invalid:focus-visible:ring-error",
        "disabled:pointer-events-none disabled:border-on-surface/12 disabled:text-on-surface/38",
        "file:mr-3 file:border-0 file:bg-transparent file:text-label-l file:text-primary",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
