import { cn } from "@/lib/utils";
import { clampPercent } from "./progress-value";

type LinearProgressProps = {
  /** 0 a 100. */
  value: number;
  /** Nome acessível do indicador. */
  label?: string;
  className?: string;
};

// M3 linear progress (determinado): trilho de 4px em secondary-container,
// indicador em primary, separados por um respiro de 4px, com o ponto de parada no fim.
export function LinearProgress({
  value,
  label = "Progresso",
  className,
}: LinearProgressProps) {
  const percent = clampPercent(value);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn("relative flex h-1 w-full items-center gap-1", className)}
    >
      {percent > 0 && (
        <div
          className="h-full shrink-0 rounded-m3-full bg-primary transition-[width] duration-(--md-sys-motion-duration-long2) ease-emphasized"
          style={{
            width: `calc(${percent}% - ${percent < 100 ? "0.125rem" : "0rem"})`,
          }}
        />
      )}
      {percent < 100 && (
        <div className="relative h-full min-w-0 flex-1 rounded-m3-full bg-secondary-container">
          <span className="absolute top-0 right-0 size-1 rounded-m3-full bg-primary" />
        </div>
      )}
    </div>
  );
}
