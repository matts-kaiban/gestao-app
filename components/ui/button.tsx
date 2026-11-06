import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// M3 common buttons: 40px de altura, cantos totalmente arredondados, label-large,
// camada de estado na cor do conteúdo e desativado em on-surface 12% / 38%.
const buttonVariants = cva(
  [
    "state-layer inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-m3-full whitespace-nowrap text-label-l select-none",
    "transition-[box-shadow,background-color] duration-(--md-sys-motion-duration-short4) ease-standard",
    "disabled:pointer-events-none disabled:text-on-surface/38 data-disabled:pointer-events-none data-disabled:text-on-surface/38",
  ],
  {
    variants: {
      variant: {
        filled:
          "bg-primary text-on-primary hover:shadow-elevation-1 disabled:bg-on-surface/12 data-disabled:bg-on-surface/12",
        tonal:
          "bg-secondary-container text-on-secondary-container hover:shadow-elevation-1 disabled:bg-on-surface/12 data-disabled:bg-on-surface/12",
        outlined:
          "border border-outline text-primary disabled:border-on-surface/12 data-disabled:border-on-surface/12",
        text: "text-primary",
        elevated:
          "bg-surface-container-low text-primary shadow-elevation-1 hover:shadow-elevation-2 disabled:bg-on-surface/12 disabled:shadow-elevation-0 data-disabled:bg-on-surface/12 data-disabled:shadow-elevation-0",
      },
      size: {
        default: "h-10 px-6 has-data-icon:pl-4",
        icon: "size-10",
      },
    },
    compoundVariants: [
      {
        variant: "text",
        size: "default",
        className: "px-3 has-data-icon:pl-3",
      },
    ],
    defaultVariants: {
      variant: "filled",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "filled",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
