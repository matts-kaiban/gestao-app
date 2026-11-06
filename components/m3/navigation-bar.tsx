"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { isActiveHref, type NavItem } from "./navigation-items";

type NavigationBarProps = {
  items: NavItem[];
  /** Rota usada para marcar o item ativo; padrão: a rota atual. */
  activeHref?: string;
  "aria-label"?: string;
  className?: string;
};

// M3 navigation bar (celular): 80px de altura em surface-container, indicador de
// 64×32px em secondary-container e ícone preenchido só no item ativo.
export function NavigationBar({
  items,
  activeHref,
  "aria-label": ariaLabel = "Navegação principal",
  className,
}: NavigationBarProps) {
  const pathname = usePathname();
  const current = activeHref ?? pathname;

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "bg-surface-container pb-[env(safe-area-inset-bottom)]",
        className,
      )}
    >
      <ul className="flex h-20 items-stretch">
        {items.map((item) => {
          const active = isActiveHref(current, item.href);
          return (
            <li key={item.href} className="flex min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="group flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-label-m outline-offset-[-3px]"
              >
                <span
                  className={cn(
                    "state-layer flex h-8 w-16 items-center justify-center rounded-m3-full transition-colors duration-(--md-sys-motion-duration-short4) ease-standard",
                    "group-hover:before:opacity-(--md-sys-state-hover-state-layer-opacity) group-focus-visible:before:opacity-(--md-sys-state-focus-state-layer-opacity) group-active:before:opacity-(--md-sys-state-pressed-state-layer-opacity)",
                    active
                      ? "bg-secondary-container text-on-secondary-container"
                      : "text-on-surface-variant",
                  )}
                >
                  <Icon name={item.icon} filled={active} />
                </span>
                <span
                  className={cn(
                    "max-w-full truncate",
                    active ? "text-on-surface" : "text-on-surface-variant",
                  )}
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
