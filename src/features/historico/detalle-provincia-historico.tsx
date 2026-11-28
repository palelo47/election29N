"use client";

import { useTema } from "@/components/theme/tema";
import { Cifra, Dialogo, Insignia } from "@/components/ui";
import { formatDelta, formatNumero, formatPorcentaje } from "@/lib/format";
import { colorPartido } from "@/lib/partidos/colores";
import type { DetalleProvinciaHistoricaData } from "./mapa-historico-utils";

interface DetalleProvinciaHistoricoProps {
  detalle: DetalleProvinciaHistoricaData | null;
  tituloConvocatoria: string;
  etiquetaAnterior: string | null;
  fuente: string;
  onCerrar: () => void;
}

/**
 * Diálogo de detalle provincial histórico (HI-07): modal en escritorio y hoja inferior en móvil,
 * con participación, votos válidos, reparto por partido y variación frente a la convocatoria anterior.
 */
export function DetalleProvinciaHistorico({
  detalle,
  tituloConvocatoria,
  etiquetaAnterior,
  fuente,
  onCerrar,
}: DetalleProvinciaHistoricoProps) {
  const tema = useTema();
  const abierto = detalle !== null;

  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={detalle?.nombre ?? ""}
      subtitulo={
        detalle ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <Insignia>
              {detalle.escanosEnJuego}{" "}
              {detalle.escanosEnJuego === 1 ? "escaño en juego" : "escaños en juego"}
            </Insignia>
            <Insignia>{tituloConvocatoria}</Insignia>
          </div>
        ) : null
      }
    >
      {detalle && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Cifra
              etiqueta="Participación"
              valor={formatPorcentaje(detalle.participacion)}
              delta={
                detalle.deltaParticipacion !== null
                  ? formatDelta(detalle.deltaParticipacion, { pct: true })
                  : undefined
              }
              detalle={etiquetaAnterior ? `vs. ${etiquetaAnterior}` : undefined}
            />
            <Cifra etiqueta="Votos válidos" valor={formatNumero(detalle.votosValidos)} />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm tabular-nums">
              <caption className="sr-only">
                Resultado por partido en {detalle.nombre} ({tituloConvocatoria})
              </caption>
              <thead>
                <tr className="border-b border-line text-xs text-ink-muted">
                  <th scope="col" className="py-2 pr-2 text-left font-medium">
                    Partido
                  </th>
                  <th scope="col" className="py-2 pr-2 text-right font-medium">
                    Votos
                  </th>
                  <th scope="col" className="py-2 pr-2 text-right font-medium">
                    %
                  </th>
                  <th scope="col" className="py-2 pr-2 text-right font-medium">
                    Esc.
                  </th>
                  {etiquetaAnterior && (
                    <th scope="col" className="py-2 text-right font-medium">
                      vs. {etiquetaAnterior}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {detalle.partidos.map((p) => {
                  const variacion =
                    p.variacionEscanos === null ? "nuevo" : formatDelta(p.variacionEscanos);
                  return (
                    <tr key={p.partidoId}>
                      <td className="py-2 pr-2">
                        <div className="flex flex-col">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <span
                              aria-hidden="true"
                              className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-line"
                              style={{
                                backgroundColor: colorPartido(p.partidoId, p.color, tema),
                              }}
                            />
                            {p.siglas}
                          </span>
                          {p.etiquetaHoy && (
                            <span className="pl-4 text-xs text-ink-muted">{p.etiquetaHoy}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 pr-2 text-right text-ink-muted">
                        {formatNumero(p.votos)}
                      </td>
                      <td className="py-2 pr-2 text-right">{formatPorcentaje(p.porcentaje)}</td>
                      <td className="py-2 pr-2 text-right font-semibold">
                        {formatNumero(p.escanos)}
                      </td>
                      {etiquetaAnterior && (
                        <td className="py-2 text-right text-ink-muted">{variacion}</td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-ink-muted">Fuente: {fuente}.</p>
        </div>
      )}
    </Dialogo>
  );
}
