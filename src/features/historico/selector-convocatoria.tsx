"use client";

import type { ConvocatoriaIndice, IdConvocatoria } from "@/lib/historico/types";

interface SelectorConvocatoriaProps {
  convocatorias: readonly ConvocatoriaIndice[];
  activa: IdConvocatoria;
  onSeleccionar: (id: IdConvocatoria) => void;
}

/**
 * Selector de convocatoria histórica (HI-01):
 * 3 columnas en móvil (390 px) y 6 desde 640 px, sin scroll horizontal.
 */
export function SelectorConvocatoria({
  convocatorias,
  activa,
  onSeleccionar,
}: SelectorConvocatoriaProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Convocatoria"
      className="grid grid-cols-3 gap-1.5 sm:grid-cols-6"
    >
      {convocatorias.map((c) => {
        const esActiva = c.id === activa;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={esActiva}
            onClick={() => onSeleccionar(c.id)}
            className={`flex min-h-[44px] flex-col items-center justify-center rounded-md px-2 py-1.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              esActiva
                ? "bg-ink text-plane"
                : "border border-line bg-surface text-ink hover:bg-surface-2"
            }`}
          >
            <span className={`text-xs ${esActiva ? "text-plane/80" : "text-ink-muted"}`}>
              {c.etiquetaCorta}
            </span>
            <span className="text-base font-semibold leading-tight tabular-nums">{c.anio}</span>
          </button>
        );
      })}
    </div>
  );
}
