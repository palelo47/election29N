"use client";

import { useState } from "react";
import { useTema } from "@/components/theme/tema";
import { Boton, Insignia } from "@/components/ui";
import { formatDelta, formatNumero, formatPorcentaje } from "@/lib/format";
import type { LinajePartido, ResultadoConvocatoria } from "@/lib/historico/types";
import { colorPartido } from "@/lib/partidos/colores";
import { construirFilasTabla } from "./historico-utils";

interface TablaPartidosProps {
  convocatoria: ResultadoConvocatoria;
  anterior: ResultadoConvocatoria | null;
  linajes: Readonly<Record<string, LinajePartido>>;
  destacadoId?: string | null;
}

/**
 * Tabla accesible de candidaturas históricas (HI-01):
 * Partido (color ajustado al tema + sigla), Escaños, Var., Votos (escritorio), % voto y Hoy.
 */
export function TablaPartidos({
  convocatoria,
  anterior,
  linajes,
  destacadoId = null,
}: TablaPartidosProps) {
  const tema = useTema();
  const [mostrarSinEscanos, setMostrarSinEscanos] = useState(false);

  const filas = construirFilasTabla(convocatoria, anterior, linajes, {
    soloConEscanos: !mostrarSinEscanos,
  });
  const totalSinEscanos = convocatoria.partidos.filter((p) => p.escanos === 0).length;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm tabular-nums">
          <thead>
            <tr className="border-b border-line text-xs text-ink-muted">
              <th scope="col" className="py-2 pr-3 text-left font-medium">
                Partido
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Escaños
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Var.
              </th>
              <th scope="col" className="hidden py-2 pr-3 text-right font-medium sm:table-cell">
                Votos
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                % voto
              </th>
              <th scope="col" className="py-2 text-left font-medium">
                Hoy
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filas.map((fila) => {
              const color = colorPartido(fila.partidoId, fila.color, tema);
              const textoVar = !fila.tieneAnterior
                ? "—"
                : fila.variacion === null
                  ? "nuevo"
                  : formatDelta(fila.variacion);
              const esDestacado = destacadoId === fila.partidoId;
              return (
                <tr key={fila.partidoId} className={esDestacado ? "bg-surface-2" : undefined}>
                  <td className="py-2 pr-3">
                    <span
                      className="inline-flex items-center gap-2 font-medium"
                      title={fila.nombre}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-line"
                        style={{ backgroundColor: color }}
                      />
                      <span>{fila.siglas}</span>
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold">
                    {formatNumero(fila.escanos)}
                  </td>
                  <td className="py-2 pr-3 text-right text-ink-muted">{textoVar}</td>
                  <td className="hidden py-2 pr-3 text-right text-ink-muted sm:table-cell">
                    {formatNumero(fila.votos)}
                  </td>
                  <td className="py-2 pr-3 text-right text-ink-muted">
                    {formatPorcentaje(fila.porcentaje)}
                  </td>
                  <td className="py-2" title={fila.detalleRelacion}>
                    <Insignia>{fila.etiquetaHoy}</Insignia>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalSinEscanos > 0 && (
        <div className="flex justify-end">
          <Boton
            tamano="sm"
            variante="fantasma"
            onClick={() => setMostrarSinEscanos((prev) => !prev)}
          >
            {mostrarSinEscanos
              ? "Ocultar candidaturas sin escaño"
              : `Ver candidaturas sin escaño (${formatNumero(totalSinEscanos)})`}
          </Boton>
        </div>
      )}
    </div>
  );
}
