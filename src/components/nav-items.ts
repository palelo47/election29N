export interface NavItem {
  readonly href: string;
  readonly label: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Resultados" },
  { href: "/pactometro", label: "Pactómetro" },
  { href: "/historico", label: "Históricos" },
  { href: "/mapa", label: "Mapa" },
] as const;

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
