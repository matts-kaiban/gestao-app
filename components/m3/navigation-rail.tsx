"use client";

import Image from "next/image";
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

// Navigation rail moderna (Figma Gestão App): 88px de largura, marca no topo,
// indicador 44×44px arredondado (rounded-2xl) em #191c18 no item ativo,
// espaçamento de 24px entre itens e ações de utilitário (configurações e ajuda) no rodapé.
export function NavigationRail({
  items,
  activeHref,
  "aria-label": ariaLabel = "Navegação principal",
  className,
}: NavigationRailProps) {
  const pathname = usePathname();
  const designRouteMap: Record<string, string> = {
    "/design/workspace": "/projetos",
    "/design/caixa": "/caixa",
    "/design/hoje": "/hoje",
    "/design/configuracoes": "/configuracoes",
  };
  const current = activeHref ?? designRouteMap[pathname] ?? pathname;

  // Separa configurações dos itens principais
  const mainItems = items.filter((item) => item.href !== "/configuracoes");
  const settingsItem = items.find((item) => item.href === "/configuracoes");

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "flex w-[88px] flex-col items-center justify-between py-6 select-none",
        className,
      )}
    >
      {/* Topo: Marca e Itens principais */}
      <div className="flex flex-col items-center gap-7">
        {/* Marca: símbolo oficial (docs/marca/simbolo/trequi-simbolo-cor.svg), decorativo */}
        <Link
          href="/projetos"
          className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#191c18]"
        >
          {/* Só o símbolo, sem fundo (pedido do Matts); a área de clique segue 52×52. */}
          <Image
            src="/brand/trequi-simbolo-cor.svg"
            alt=""
            aria-hidden="true"
            width={42}
            height={28}
            unoptimized
            data-testid="rail-brand-symbol"
          />
          <span className="sr-only">trequi · Início</span>
        </Link>

        {/* Lista de destinos principais */}
        <ul className="flex flex-col items-center gap-6">
          {mainItems.map((item) => {
            const active = isActiveHref(current, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="group flex flex-col items-center text-center outline-none"
                >
                  <span
                    className={cn(
                      "flex items-center justify-center rounded-full transition-all duration-200",
                      active
                        ? "h-[52px] w-[52px] bg-[#191c18] text-white shadow-xs"
                        : "h-[44px] w-[44px] bg-white text-[#191c18] shadow-2xs hover:bg-white/80",
                    )}
                  >
                    <Icon name={item.icon} size={20} filled={active} />
                  </span>
                  <span
                    className={cn(
                      "mt-1.5 text-[11px] tracking-tight transition-colors",
                      active
                        ? "text-[#191c18] font-medium"
                        : "text-on-surface-variant font-normal",
                    )}
                  >
                    {item.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Rodapé: Configurações e Ajuda */}
      <div className="flex flex-col items-center gap-5">
        {settingsItem && (
          <div>
            <Link
              href={settingsItem.href}
              aria-current={
                isActiveHref(current, settingsItem.href) ? "page" : undefined
              }
              className="group flex flex-col items-center text-center outline-none"
            >
              <span
                className={cn(
                  "flex items-center justify-center rounded-full transition-all duration-200",
                  isActiveHref(current, settingsItem.href)
                    ? "h-[52px] w-[52px] bg-[#191c18] text-white shadow-xs"
                    : "h-[44px] w-[44px] bg-white text-[#191c18] shadow-2xs hover:bg-white/80",
                )}
              >
                <Icon
                  name={settingsItem.icon}
                  size={20}
                  filled={isActiveHref(current, settingsItem.href)}
                />
              </span>
              <span
                className={cn(
                  "mt-1.5 text-[11px] tracking-tight transition-colors",
                  isActiveHref(current, settingsItem.href)
                    ? "text-[#191c18] font-medium"
                    : "text-on-surface-variant font-normal",
                )}
              >
                {settingsItem.label}
              </span>
            </Link>
          </div>
        )}

        {/* Botão de Ajuda */}
        <button
          type="button"
          aria-label="Central de ajuda"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#191c18] shadow-2xs border border-black/5 transition-transform hover:scale-105 active:scale-95"
          onClick={() => {
            // Pode abrir atalho ou modal de ajuda
          }}
        >
          <Icon name="help" size={20} />
        </button>
      </div>
    </nav>
  );
}
