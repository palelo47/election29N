"use client";

import { useMemo, useState } from "react";
import { EvolucionChart } from "@/components/graficos/evolucion-chart";
import { useTema } from "@/components/theme/tema";
import { Boton, EstadoVacio, Insignia, Leyenda, Tarjeta } from "@/components/ui";
import { formatNumero, formatPorcentaje } from "@/lib/format";
import type { LinajePartido, ResultadoConvocatoria } from "@/lib/historico/types";
import { filasTablaEvolucion, seriesEvolucion } from "./evolucion-utils";

export interface EvolucionSlotProps {
  convocatoria: ResultadoConvocatoria;
  linajes: Readonly<Record<string, LinajePartido>>;
}

/**
 * Sección «Escaños según el voto escrutado» (HI-06): cómo se movió el reparto mientras subía el
 * escrutinio. Señala siempre el origen de la serie (HI-01) y ofrece la misma información en tabla.
 */
export function EvolucionSlot({ convocatoria, linajes }: EvolucionSlotProps) {
  const { evolucion } = convocatoria;
  const tema = useTema();
  const [verTabla, setVerTabla] = useState(false);
  const series = useMemo(
    () => seriesEvolucion(convocatoria, linajes, tema),
    [convocatoria, linajes, tema],
  );
  const filas = useMemo(() => filasTablaEvolucion(series), [series]);
  const hayPorAsignar = filas.some((f) => f.porAsignar > 0);

  const insignia =
    evolucion.origen === "real" ? (
      <Insignia tono="bien">Datos reales de la noche</Insignia>
    ) : evolucion.origen === "reconstruida_municipal" ? (
      <Insignia tono="aviso">Reconstrucción con votos municipales</Insignia>
    ) : null;

  const sinSerie = evolucion.origen === "no_disponible" || series.length === 0;

  return (
    <Tarjeta
      titulo="Escaños según el voto escrutado"
      extra={
        sinSerie ? (
          insignia
        ) : (
          <span className="flex flex-wrap items-center justify-end gap-2">
            {insignia}
            <Boton
              tamano="sm"
              variante="fantasma"
              aria-label={verTabla ? "Ver gráfica de evolución" : "Ver evolución en tabla"}
              aria-pressed={verTabla}
              onClick={() => setVerTabla((v) => !v)}
            >
              {verTabla ? "Ver gráfica" : "Ver tabla"}
            </Boton>
          </span>
        )
      }
    >
      {sinSerie ? (
        <EstadoVacio titulo="No hay serie de escrutinio para esta convocatoria">
          {evolucion.notaMetodologica}
        </EstadoVacio>
      ) : (
        <div className="space-y-3">
          {verTabla ? (
            <div className="max-h-96 overflow-auto">
              <table className="w-full border-collapse text-sm tabular-nums">
                <caption className="sr-only">
                  Escaños de cada partido según el porcentaje escrutado
                </caption>
                <thead className="sticky top-0 bg-surface">
                  <tr className="border-b border-line text-xs text-ink-muted">
                    <th scope="col" className="py-2 pr-3 text-left font-medium">
                      Escrutado
                    </th>
                    {series.map((s) => (
                      <th key={s.id} scope="col" className="py-2 pr-3 text-right font-medium">
                        {s.siglas}
                      </th>
                    ))}
                    {hayPorAsignar && (
                      <th scope="col" className="py-2 text-right font-medium">
                        Por asignar
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filas.map((f) => (
                    <tr key={f.porcEscrutado}>
                      <th scope="row" className="py-1.5 pr-3 text-left font-normal text-ink-muted">
                        {formatPorcentaje(f.porcEscrutado)}
                      </th>
                      {f.escanos.map((e, i) => (
                        <td key={series[i]!.id} className="py-1.5 pr-3 text-right">
                          {formatNumero(e)}
                        </td>
                      ))}
                      {hayPorAsignar && (
                        <td className="py-1.5 text-right text-ink-muted">
                          {f.porAsignar > 0 ? formatNumero(f.porAsignar) : "—"}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EvolucionChart series={series} />
          )}
          <Leyenda
            titulo="Escaños al 100 % escrutado"
            elementos={series.map((s) => ({
              id: s.id,
              etiqueta: s.siglas,
              color: s.color,
              valor: formatNumero(s.final),
            }))}
          />
          <p className="text-sm text-ink-muted">{evolucion.notaMetodologica}</p>
        </div>
      )}
    </Tarjeta>
  );
}
