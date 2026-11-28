"use client";

import { EstadoVacio, Insignia, Tarjeta } from "@/components/ui";
import { formatNumero } from "@/lib/format";
import type { LinajePartido, ResultadoConvocatoria } from "@/lib/historico/types";

export interface EvolucionSlotProps {
  convocatoria: ResultadoConvocatoria;
  linajes: Readonly<Record<string, LinajePartido>>;
}

/**
 * Sección «Escaños según el voto escrutado».
 * Señala siempre el origen de la serie (HI-01); HI-06 sustituirá el cuerpo cuando
 * `origen !== "no_disponible"` por la gráfica interactiva de líneas con ECharts.
 */
export function EvolucionSlot({ convocatoria }: EvolucionSlotProps) {
  const { evolucion } = convocatoria;

  const insignia =
    evolucion.origen === "real" ? (
      <Insignia tono="bien">Datos reales de la noche</Insignia>
    ) : evolucion.origen === "reconstruida_municipal" ? (
      <Insignia tono="aviso">Reconstrucción con votos municipales</Insignia>
    ) : null;

  return (
    <Tarjeta titulo="Escaños según el voto escrutado" extra={insignia}>
      {evolucion.origen === "no_disponible" ? (
        <EstadoVacio titulo="No hay serie de escrutinio para esta convocatoria">
          {evolucion.notaMetodologica}
        </EstadoVacio>
      ) : (
        <div className="space-y-3">
          <EstadoVacio titulo="Gráfica de evolución lista para conectar (HI-06)">
            Serie cargada con {formatNumero(evolucion.puntos.length)} cortes (del 5 % al 100 %
            escrutado).
          </EstadoVacio>
          <p className="text-sm text-ink-muted">{evolucion.notaMetodologica}</p>
        </div>
      )}
    </Tarjeta>
  );
}
