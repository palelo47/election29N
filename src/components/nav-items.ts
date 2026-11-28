export interface NavItem {
  readonly href: string;
  readonly label: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Pactómetro" },
  { href: "/historico", label: "Históricos" },
  { href: "/mapa", label: "Mapa" },
  { href: "/porra", label: "Porra" },
] as const;

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
