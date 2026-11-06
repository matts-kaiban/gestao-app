import type { IconName } from "@/lib/design/icons";
import { cn } from "@/lib/utils";

export type IconProps = {
  name: IconName;
  /** Preenchido (FILL 1): só no item ativo da navegação, como manda o M3. */
  filled?: boolean;
  size?: 20 | 24 | 40;
  /** Sem `label`, o ícone é decorativo e fica escondido dos leitores de tela. */
  label?: string;
  className?: string;
};

export function Icon({
  name,
  filled = false,
  size = 24,
  label,
  className,
}: IconProps) {
  return (
    <span
      className={cn("material-symbols-outlined", className)}
      data-icon={name}
      data-filled={filled}
      data-size={size}
      translate="no"
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      {name}
    </span>
  );
}
