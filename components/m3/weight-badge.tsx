import { cn } from "@/lib/utils";

// Cores do Figma "Gestão App" (tags de esforço em pílula clara). Fixas, e não
// tokens M3, para a tag não escurecer quando o sistema está no modo escuro.
const WEIGHTS = {
  1: { label: "Leve", className: "bg-[#e6f4ea] text-[#23804d]" },
  2: { label: "Média", className: "bg-[#fff1bf] text-[#7a5c00]" },
  3: { label: "Pesada", className: "bg-[#ffe1d6] text-[#9a3412]" },
} as const;

type WeightBadgeProps = { weight: 1 | 2 | 3; className?: string };

// Selo do peso da tarefa (leve = 1, média = 2, pesada = 3).
export function WeightBadge({ weight, className }: WeightBadgeProps) {
  const { label, className: colors } = WEIGHTS[weight];
  return (
    <span
      data-weight={weight}
      className={cn(
        "inline-flex h-6 items-center rounded-full px-2.5 font-sans text-[12px] leading-none font-medium whitespace-nowrap",
        colors,
        className,
      )}
    >
      <span className="sr-only">Peso: </span>
      {label}
    </span>
  );
}
