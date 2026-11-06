import { cn } from "@/lib/utils";

const WEIGHTS = {
  1: { label: "Leve", className: "bg-leve-container text-on-leve-container" },
  2: {
    label: "Média",
    className: "bg-media-container text-on-media-container",
  },
  3: {
    label: "Pesada",
    className: "bg-pesada-container text-on-pesada-container",
  },
} as const;

type WeightBadgeProps = { weight: 1 | 2 | 3; className?: string };

// Selo do peso da tarefa (leve = 1, média = 2, pesada = 3), nas cores customizadas
// harmonizadas com a semente.
export function WeightBadge({ weight, className }: WeightBadgeProps) {
  const { label, className: colors } = WEIGHTS[weight];
  return (
    <span
      data-weight={weight}
      className={cn(
        "inline-flex h-6 items-center rounded-m3-sm px-2 text-label-m whitespace-nowrap",
        colors,
        className,
      )}
    >
      <span className="sr-only">Peso: </span>
      {label}
    </span>
  );
}
