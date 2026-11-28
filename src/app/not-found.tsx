import type { Metadata } from "next";
import Link from "next/link";
import { NAV_ITEMS } from "@/components/nav-items";

export const metadata: Metadata = {
  title: "Página no encontrada · Elecciones Generales 29N",
};

/**
 * 404 de toda la app: rutas que no existen y llamadas a `notFound()`.
 * Va dentro del layout raíz (cabecera y tema incluidos). Solo es de servidor, porque
 * Next la envía con todas las rutas.
 */
export default function NotFound() {
  // La portada ya es el botón principal; el resto de secciones van como accesos secundarios.
  const otrasSecciones = NAV_ITEMS.filter((item) => item.href !== "/");
  const portada = NAV_ITEMS.find((item) => item.href === "/");

  return (
    <section
      aria-labelledby="titulo-404"
      className="mx-auto flex max-w-xl flex-col items-center py-10 text-center sm:py-16"
    >
      <p
        aria-hidden="true"
        className="text-7xl font-bold tracking-tight text-ink-muted tabular-nums sm:text-8xl"
      >
        404
      </p>
      <h1 id="titulo-404" className="mt-4 text-2xl font-bold tracking-tight">
        Esta página no existe
      </h1>
      <p className="mt-2 text-sm text-ink-muted">
        Puede que el enlace esté mal escrito o que la página se haya movido. Los resultados de la
        noche siguen en la portada.
      </p>

      <Link
        href="/"
        className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-md bg-ink px-4 text-base font-medium text-plane hover:opacity-90 sm:w-auto"
      >
        Ir a {portada?.label ?? "la portada"}
      </Link>

      {otrasSecciones.length > 0 && (
        <nav aria-label="Otras secciones" className="mt-8 w-full border-t border-line pt-6">
          <p className="text-sm text-ink-muted">O ve a otra sección</p>
          <ul className="mt-3 flex flex-wrap justify-center gap-2">
            {otrasSecciones.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="inline-flex h-11 items-center justify-center rounded-md border border-line bg-surface px-4 text-base font-medium text-ink hover:bg-surface-2"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </section>
  );
}
