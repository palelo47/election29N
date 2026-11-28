"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isNavItemActive, NAV_ITEMS } from "@/components/nav-items";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export function SiteNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-plane/90 backdrop-blur">
      {/* Móvil: marca + tema arriba y las secciones en una fila de pestañas iguales de 44 px
          (tantas columnas como secciones). Desde sm: todo en una fila y más compacto. */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center text-base font-semibold tracking-tight sm:min-h-9"
        >
          Elecciones 29N
        </Link>
        <div className="ml-auto sm:order-last sm:ml-0">
          <ThemeToggle />
        </div>
        <nav
          aria-label="Navegación principal"
          className="grid w-full gap-1 sm:ml-auto sm:flex sm:w-auto sm:items-center"
          style={{ gridTemplateColumns: `repeat(${NAV_ITEMS.length}, minmax(0, 1fr))` }}
        >
          {NAV_ITEMS.map((item) => {
            const isActive = isNavItemActive(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex min-h-11 items-center justify-center rounded-md px-1 text-center text-xs font-medium sm:min-h-9 sm:px-3 sm:text-sm ${
                  isActive
                    ? "bg-ink text-plane"
                    : "text-ink-muted hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
