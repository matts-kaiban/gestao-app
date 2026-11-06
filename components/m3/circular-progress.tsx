import { cn } from "@/lib/utils";
import { clampPercent } from "./progress-value";

type CircularProgressProps = {
  /** 0 a 100. */
  value: number;
  /** Nome acessível do indicador. */
  label?: string;
  className?: string;
};

// M3 circular progress (determinado): 48px, traço de 4px, indicador em primary
// sobre trilho secondary-container, começando no topo e girando no sentido horário.
export function CircularProgress({
  value,
  label = "Progresso",
  className,
}: CircularProgressProps) {
  const percent = clampPercent(value);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn("inline-flex size-12 shrink-0", className)}
    >
      <svg
        viewBox="0 0 48 48"
        className="size-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="24"
          cy="24"
          r="20"
          fill="none"
          strokeWidth="4"
          className="stroke-secondary-container"
        />
        {percent > 0 && (
          <circle
            cx="24"
            cy="24"
            r="20"
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${percent} 100`}
            className="stroke-primary transition-[stroke-dasharray] duration-(--md-sys-motion-duration-long2) ease-emphasized"
          />
        )}
      </svg>
    </div>
  );
}
