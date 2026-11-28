"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { HemicicloChart } from "@/components/graficos/hemiciclo-chart";
import {
  Boton,
  Cargando,
  Cifra,
  EstadoError,
  EstadoVacio,
  Insignia,
  Leyenda,
  Tarjeta,
  UltimaActualizacion,
} from "@/components/ui";
import { useTema } from "@/components/theme/tema";
import { formatDelta, formatNumero, formatPorcentaje } from "@/lib/format";
import type { EstadoEnDirecto, ResumenEnDirecto } from "@/lib/sources/types";
import { escanosAsignados, gruposHemiciclo, partidosCabecera } from "./portada-utils";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}

/**
 * Cabecera de la portada (DS-04, diseño DS-01): última actualización, hemiciclo en directo con
 * tabla alternativa y cifras del escrutinio. Comparte las claves de TanStack Query con el mapa,
 * así que no hace peticiones extra.
 */
export function CabeceraResultados() {
  const tema = useTema();
  const [verTabla, setVerTabla] = useState(false);

  const estadoQuery = useQuery<EstadoEnDirecto>({
    queryKey: ["live", "estado"],
    queryFn: () => fetchJson<EstadoEnDirecto>("/api/live/estado"),
    refetchInterval: (query) => query.state.data?.pollMs ?? 30_000,
    refetchIntervalInBackground: false,
  });
  const pollMs = estadoQuery.data?.pollMs ?? 30_000;
  const hayEscrutinio =
    estadoQuery.data?.modo === "simulacion" || Boolean(estadoQuery.data?.abierto);
  const resumenQuery = useQuery<ResumenEnDirecto>({
    queryKey: ["live", "resumen", "congreso"],
    queryFn: () => fetchJson<ResumenEnDirecto>("/api/live/resumen?e=congreso"),
    enabled: hayEscrutinio,
    refetchInterval: pollMs,
    refetchIntervalInBackground: false,
  });

  const resumen = resumenQuery.data;
  const partidos = useMemo(() => (resumen ? partidosCabecera(resumen, tema) : []), [resumen, tema]);
  const grupos = useMemo(() => gruposHemiciclo(partidos), [partidos]);
  const asignados = escanosAsignados(partidos);
  const desactualizado = Boolean(estadoQuery.data?.stale || resumen?.stale);
  const actualizadoEn = resumen?.cabecera.actualizadoEn ?? estadoQuery.data?.actualizadoEn ?? null;

  const cabeceraPagina = (
    <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Resultados</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          Elecciones generales · 29 de noviembre de 2026
          {estadoQuery.data?.modo === "simulacion" && <Insignia>Simulación · 2023</Insignia>}
        </p>
      </div>
      {hayEscrutinio && (
        <UltimaActualizacion fecha={actualizadoEn} desactualizado={desactualizado} />
      )}
    </header>
  );

  let cuerpo: React.ReactNode;
  if (estadoQuery.isLoading || (hayEscrutinio && resumenQuery.isLoading && !resumen)) {
    cuerpo = <Cargando etiqueta="Cargando resultados…" alto="h-72" />;
  } else if (estadoQuery.isError || (hayEscrutinio && resumenQuery.isError && !resumen)) {
    cuerpo = (
      <EstadoError
        titulo="No se han podido cargar los resultados"
        onReintentar={() => {
          void estadoQuery.refetch();
          if (hayEscrutinio) void resumenQuery.refetch();
        }}
      >
        Se vuelve a intentar automáticamente.
      </EstadoError>
    );
  } else if (!hayEscrutinio || !resumen) {
    cuerpo = (
      <EstadoVacio titulo="Aún no hay resultados">
        Los primeros datos llegan a las 21:00, cuando cierran los colegios en Canarias.
      </EstadoVacio>
    );
  } else {
    const c = resumen.cabecera;
    cuerpo = (
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="min-w-0 lg:col-span-3">
          <Tarjeta
            titulo="Congreso"
            extra={
              <span className="flex items-center gap-2">
                <span className="tabular-nums">{formatNumero(asignados)} de 350 asignados</span>
                <Boton
                  tamano="sm"
                  variante="fantasma"
                  aria-label={verTabla ? "Ver hemiciclo" : "Ver escaños en tabla"}
                  onClick={() => setVerTabla((v) => !v)}
                >
                  {verTabla ? "Ver hemiciclo" : "Ver tabla"}
                </Boton>
              </span>
            }
          >
            {verTabla ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm tabular-nums">
                  <caption className="sr-only">Escaños por partido en el escrutinio</caption>
                  <thead>
                    <tr className="border-b border-line text-xs text-ink-muted">
                      <th className="py-2 pr-3 text-left font-medium">Partido</th>
                      <th className="py-2 pr-3 text-right font-medium">Escaños</th>
                      <th className="py-2 text-right font-medium">% voto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {[...partidos]
                      .sort((a, b) => b.escanos - a.escanos || b.porcentaje - a.porcentaje)
                      .map((p) => (
                        <tr key={p.agrupacion}>
                          <td className="py-2 pr-3">
                            <span className="inline-flex items-center gap-2 font-medium">
                              <span
                                aria-hidden="true"
                                className="inline-block size-2.5 rounded-full ring-1 ring-line"
                                style={{ backgroundColor: p.color }}
                              />
                              {p.siglas}
                            </span>
                          </td>
                          <td className="py-2 pr-3 text-right font-semibold">{p.escanos}</td>
                          <td className="py-2 text-right text-ink-muted">
                            {formatPorcentaje(p.porcentaje)}
                          </td>
                        </tr>
                      ))}
                    {asignados < 350 && (
                      <tr>
                        <td className="py-2 pr-3 text-ink-muted">Por asignar</td>
                        <td className="py-2 pr-3 text-right text-ink-muted">{350 - asignados}</td>
                        <td />
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="space-y-3">
                <HemicicloChart grupos={grupos} total={350} mayoria={176} />
                <Leyenda
                  titulo="Escaños por partido"
                  elementos={[...partidos]
                    .sort((a, b) => b.escanos - a.escanos)
                    .map((p) => ({
                      id: p.agrupacion,
                      etiqueta: p.siglas,
                      color: p.color,
                      valor: String(p.escanos),
                    }))}
                />
              </div>
            )}
          </Tarjeta>
        </div>
        <div className="lg:col-span-2">
          <Tarjeta titulo="Escrutinio">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
              <Cifra etiqueta="Escrutado" valor={formatPorcentaje(c.porcEscrutado)} tamano="lg" />
              <Cifra
                etiqueta="Circunscripciones"
                valor={`${c.circunscripcionesConDatos} de ${c.totalCircunscripciones}`}
                detalle="con datos"
              />
              <Cifra
                etiqueta="Participación"
                valor={c.porcEscrutado > 0 ? formatPorcentaje(c.participacion) : "—"}
                delta={
                  c.participacion2023 > 0 && c.porcEscrutado > 0
                    ? formatDelta(c.participacion - c.participacion2023, { pct: true })
                    : undefined
                }
                detalle={c.participacion2023 > 0 && c.porcEscrutado > 0 ? "vs. 2023" : undefined}
              />
            </div>
          </Tarjeta>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {cabeceraPagina}
      {cuerpo}
    </div>
  );
}
