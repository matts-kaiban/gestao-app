import type * as React from "react";
import { cn } from "@/lib/utils";

// M3 outlined text field multilinha: mesmo contorno do Input, cresce com o texto
// (field-sizing) a partir de 56px e rola depois de um limite.
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "field-sizing-content max-h-60 min-h-14 w-full min-w-0 resize-none rounded-m3-xs border border-outline bg-transparent px-4 py-4 text-body-l text-on-surface caret-primary outline-none",
        "transition-[border-color,box-shadow] duration-(--md-sys-motion-duration-short2) ease-standard",
        "placeholder:text-on-surface-variant hover:border-on-surface",
        "focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset",
        "aria-invalid:border-error aria-invalid:caret-error aria-invalid:focus-visible:ring-error",
        "disabled:pointer-events-none disabled:border-on-surface/12 disabled:text-on-surface/38",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
