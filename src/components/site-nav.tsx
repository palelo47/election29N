"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isNavItemActive, NAV_ITEMS } from "@/components/nav-items";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export function SiteNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-plane/90 backdrop-blur">
      {/* Móvil: marca + tema arriba y las cuatro secciones en una fila de pestañas iguales.
          Desde sm: todo en una fila. */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
        <Link href="/" className="text-base font-semibold tracking-tight">
          Elecciones 29N
        </Link>
        <div className="ml-auto sm:order-last sm:ml-0">
          <ThemeToggle />
        </div>
        <nav
          aria-label="Navegación principal"
          className="grid w-full grid-cols-4 gap-1 sm:ml-auto sm:flex sm:w-auto sm:items-center"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = isNavItemActive(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`rounded-md px-2 py-1.5 text-center text-sm font-medium sm:px-3 ${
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
