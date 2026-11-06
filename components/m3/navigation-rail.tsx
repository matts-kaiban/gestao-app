"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { isActiveHref, type NavItem } from "./navigation-items";

type NavigationRailProps = {
  items: NavItem[];
  /** Rota usada para marcar o item ativo; padrão: a rota atual. */
  activeHref?: string;
  "aria-label"?: string;
  className?: string;
};

// M3 navigation rail (computador): 80px de largura, indicador de 56×32px em
// secondary-container e ícone preenchido só no item ativo, rótulo label-medium.
export function NavigationRail({
  items,
  activeHref,
  "aria-label": ariaLabel = "Navegação principal",
  className,
}: NavigationRailProps) {
  const pathname = usePathname();
  const current = activeHref ?? pathname;

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "flex w-20 flex-col items-center bg-surface py-3",
        className,
      )}
    >
      <ul className="flex flex-col gap-3">
        {items.map((item) => {
          const active = isActiveHref(current, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="group flex w-20 flex-col items-center gap-1 rounded-m3-md text-label-m outline-offset-0"
              >
                <span
                  className={cn(
                    "state-layer flex h-8 w-14 items-center justify-center rounded-m3-full transition-colors duration-(--md-sys-motion-duration-short4) ease-standard",
                    "group-hover:before:opacity-(--md-sys-state-hover-state-layer-opacity) group-focus-visible:before:opacity-(--md-sys-state-focus-state-layer-opacity) group-active:before:opacity-(--md-sys-state-pressed-state-layer-opacity)",
                    active
                      ? "bg-secondary-container text-on-secondary-container"
                      : "text-on-surface-variant",
                  )}
                >
                  <Icon name={item.icon} filled={active} />
                </span>
                <span
                  className={
                    active ? "text-on-surface" : "text-on-surface-variant"
                  }
                >
                  {item.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
