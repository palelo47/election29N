"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Cargando,
  Cifra,
  Dialogo,
  EstadoError,
  EstadoVacio,
  Insignia,
  UltimaActualizacion,
} from "@/components/ui";
import { useTema } from "@/components/theme/tema";
import { formatDelta, formatNombreAmbito, formatNumero, formatPorcentaje } from "@/lib/format";
import { colorPartido } from "@/lib/partidos/colores";
import type { DetalleAmbito } from "@/lib/sources/types";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}

/** Canarias cierra una hora más tarde: lo explicamos cuando aún no tiene datos. */
const CANARIAS = new Set(["35", "38"]);

export interface ProvinciaElegida {
  ambitoId: string;
  codigo: string;
  nombre: string;
  escanosEnJuego: number;
}

interface DetalleProvinciaProps {
  provincia: ProvinciaElegida | null;
  pollMs: number;
  onCerrar: () => void;
}

/**
 * Detalle de una provincia (DS-06, diseño DS-01): modal en escritorio y hoja inferior en móvil,
 * con /api/live/ambito/[scopeId] y polling mientras está abierto.
 */
export function DetalleProvincia({ provincia, pollMs, onCerrar }: DetalleProvinciaProps) {
  const tema = useTema();
  const abierto = provincia !== null;
  const query = useQuery<DetalleAmbito>({
    queryKey: ["live", "ambito", provincia?.ambitoId],
    queryFn: () => fetchJson<DetalleAmbito>(`/api/live/ambito/${provincia!.ambitoId}`),
    enabled: abierto,
    refetchInterval: abierto ? pollMs : false,
    refetchIntervalInBackground: false,
  });

  const detalle = query.data?.detalleProvincia;
  const metas = query.data?.partidos ?? {};
  const escanosEnJuego = detalle?.escanosEnJuego || provincia?.escanosEnJuego || 0;

  let cuerpo: React.ReactNode = null;
  if (abierto) {
    if (query.isLoading && !query.data) {
      cuerpo = <Cargando etiqueta="Cargando provincia…" alto="h-48" />;
    } else if (query.isError && !query.data) {
      cuerpo = (
        <EstadoError
          titulo="No se ha podido cargar la provincia"
          onReintentar={() => {
            void query.refetch();
          }}
        >
          Se vuelve a intentar automáticamente.
        </EstadoError>
      );
    } else if (!detalle || detalle.porcEscrutado <= 0) {
      cuerpo = (
        <EstadoVacio titulo="Aún no hay votos escrutados">
          {CANARIAS.has(provincia.codigo)
            ? "En Canarias los colegios cierran una hora más tarde."
            : "Los primeros datos de esta provincia llegarán en breve."}
        </EstadoVacio>
      );
    } else {
      const conDelta = detalle.participacion2023 > 0;
      cuerpo = (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Cifra etiqueta="Escrutado" valor={formatPorcentaje(detalle.porcEscrutado)} />
            <Cifra
              etiqueta="Participación"
              valor={formatPorcentaje(detalle.participacion)}
              delta={
                conDelta
                  ? formatDelta(detalle.participacion - detalle.participacion2023, { pct: true })
                  : undefined
              }
              detalle={conDelta ? "vs. 2023" : undefined}
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm tabular-nums">
              <caption className="sr-only">
                Resultado por partido en {formatNombreAmbito(provincia.nombre)}
              </caption>
              <thead>
                <tr className="border-b border-line text-xs text-ink-muted">
                  <th className="py-2 pr-2 text-left font-medium">Partido</th>
                  <th className="py-2 pr-2 text-right font-medium">Votos</th>
                  <th className="py-2 pr-2 text-right font-medium">%</th>
                  <th className="py-2 pr-2 text-right font-medium">Esc.</th>
                  <th className="py-2 text-right font-medium">vs. 2023</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {detalle.partidos.map((p) => {
                  const meta = metas[p.agrupacion];
                  const variacion =
                    p.escanos2023 === null ? "nuevo" : formatDelta(p.escanos - p.escanos2023);
                  return (
                    <tr key={p.agrupacion}>
                      <td className="py-2 pr-2">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <span
                            aria-hidden="true"
                            className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-line"
                            style={{
                              backgroundColor: colorPartido(p.agrupacion, meta?.color, tema),
                            }}
                          />
                          {meta?.siglas ?? p.agrupacion}
                        </span>
                      </td>
                      <td className="py-2 pr-2 text-right text-ink-muted">
                        {formatNumero(p.votos)}
                      </td>
                      <td className="py-2 pr-2 text-right">{formatPorcentaje(p.porcentaje)}</td>
                      <td className="py-2 pr-2 text-right font-semibold">{p.escanos}</td>
                      <td className="py-2 text-right text-ink-muted">{variacion}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
            <UltimaActualizacion fecha={detalle.actualizadoEn} desactualizado={query.data?.stale} />
            <span>Fuente: Ministerio del Interior</span>
          </p>
        </div>
      );
    }
  }

  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={provincia ? formatNombreAmbito(provincia.nombre) : ""}
      subtitulo={
        provincia ? (
          <Insignia>
            {escanosEnJuego} {escanosEnJuego === 1 ? "escaño en juego" : "escaños en juego"}
          </Insignia>
        ) : null
      }
    >
      {cuerpo}
    </Dialogo>
  );
}
