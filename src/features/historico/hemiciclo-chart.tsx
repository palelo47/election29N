"use client";

import { useMemo } from "react";
import { formatNumero } from "@/lib/format";
import { HemicicloChart as HemicicloBase } from "@/components/graficos/hemiciclo-chart";
import { MAYORIA_ABSOLUTA } from "@/lib/historico/types";
import type { GrupoHemiciclo } from "./hemiciclo-utils";

interface HemicicloChartProps {
  grupos: readonly GrupoHemiciclo[];
  destacadoId: string | null;
  onSeleccionar?: (id: string | null) => void;
}

/**
 * Hemiciclo de Históricos: el componente común (`src/components/graficos/hemiciclo-chart.tsx`)
 * con el detalle de rebrandings y alianzas en el tooltip.
 */
export function HemicicloChart({ grupos, destacadoId, onSeleccionar }: HemicicloChartProps) {
  const graficos = useMemo(
    () =>
      grupos.map((g) => ({
        id: g.id,
        siglas: g.siglas,
        color: g.color,
        escanos: g.escanos,
        porcentaje: g.porcentaje,
        detalle:
          g.constituyentes.length > 1
            ? [g.constituyentes.map((c) => `${c.siglas} (${formatNumero(c.escanos)})`).join(" + ")]
            : g.tipoRelacion !== "continuidad"
              ? [g.etiquetaHoy]
              : [],
      })),
    [grupos],
  );
  return (
    <HemicicloBase
      grupos={graficos}
      total={350}
      mayoria={MAYORIA_ABSOLUTA}
      destacadoId={destacadoId}
      onSeleccionar={onSeleccionar}
    />
  );
}
