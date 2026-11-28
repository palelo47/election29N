import type { ReactNode } from "react";

interface TarjetaProps {
  titulo?: ReactNode;
  /** Acción o dato a la derecha del título (p. ej. la última actualización). */
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Contenedor de sección: superficie, borde fino y título opcional. */
export function Tarjeta({ titulo, extra, children, className = "" }: TarjetaProps) {
  return (
    <section className={`rounded-xl border border-line bg-surface p-4 sm:p-5 ${className}`}>
      {(titulo || extra) && (
        <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          {titulo && <h2 className="text-base font-semibold tracking-tight">{titulo}</h2>}
          {extra && <div className="text-sm text-ink-muted">{extra}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
