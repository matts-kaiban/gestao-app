import type { IconName } from "@/lib/design/icons";

/** Item da navegação principal (rail no computador, bar no celular). */
export type NavItem = { href: string; icon: IconName; label: string };

/** O item é ativo na própria rota e nas rotas filhas (/projetos/123 ativa /projetos). */
export function isActiveHref(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
