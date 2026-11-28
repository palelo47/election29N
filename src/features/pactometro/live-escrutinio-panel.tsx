"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Cargando,
  EstadoError,
  EstadoVacio,
  Insignia,
  Tarjeta,
  UltimaActualizacion,
} from "@/components/ui";
import { useTema } from "@/components/theme/tema";
import { formatNumero, formatPorcentaje } from "@/lib/format";
import { colorPartido } from "@/lib/partidos/colores";
import type { EstadoEnDirecto, ResumenEnDirecto } from "@/lib/sources";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

export function LiveEscrutinioPanel() {
  const tema = useTema();
  const estadoQuery = useQuery<EstadoEnDirecto>({
    queryKey: ["live", "estado"],
    queryFn: () => fetchJson<EstadoEnDirecto>("/api/live/estado"),
    refetchInterval: (query) => query.state.data?.pollMs ?? 30_000,
    refetchIntervalInBackground: false,
  });

  const pollMs = estadoQuery.data?.pollMs ?? 30_000;
  const shouldPollResumen =
    estadoQuery.data?.modo === "simulacion" || Boolean(estadoQuery.data?.abierto);

  const resumenQuery = useQuery<ResumenEnDirecto>({
    queryKey: ["live", "resumen", "congreso"],
    queryFn: () => fetchJson<ResumenEnDirecto>("/api/live/resumen?e=congreso"),
    enabled: shouldPollResumen,
    refetchInterval: pollMs,
    refetchIntervalInBackground: false,
  });

  const estado = estadoQuery.data;
  const resumen = resumenQuery.data;

  if (estadoQuery.isLoading) {
    return <Cargando etiqueta="Conectando con los resultados…" alto="h-64" />;
  }

  if (estadoQuery.isError) {
    return (
      <EstadoError
        titulo="No se ha podido consultar el escrutinio"
        onReintentar={() => {
          void estadoQuery.refetch();
        }}
      >
        Se vuelve a intentar automáticamente.
      </EstadoError>
    );
  }

  const porcEscrutado = resumen?.nacional.porcEscrutado ?? estado?.porcEscrutado ?? 0;
  const totalEscanos = resumen?.nacional.partidos.reduce((sum, p) => sum + p.escanos, 0) ?? 0;
  const provinciasConDatos =
    resumen?.circunscripciones.filter((c) => c.porcEscrutado > 0).length ?? 0;
  const topPartidos =
    resumen?.nacional.partidos.filter((p) => p.escanos > 0 || p.porcentaje >= 1).slice(0, 10) ?? [];
  const actualizadoEn = resumen?.nacional.actualizadoEn ?? estado?.actualizadoEn ?? null;
  const desactualizado = Boolean(estado?.stale || resumen?.stale);

  return (
    <Tarjeta
      titulo={
        <span className="flex flex-wrap items-center gap-2">
          Escrutinio del Congreso
          <Insignia>{estado?.modo === "simulacion" ? "Simulación · 2023" : "Directo"}</Insignia>
        </span>
      }
      extra={<UltimaActualizacion fecha={actualizadoEn} desactualizado={desactualizado} />}
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm tabular-nums">
            <span className="font-semibold">{formatPorcentaje(porcEscrutado)} escrutado</span>
            <span className="text-ink-muted">
              {formatNumero(totalEscanos)} de 350 escaños asignados
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Porcentaje escrutado"
            aria-valuenow={Math.round(porcEscrutado)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full overflow-hidden rounded-full bg-surface-2"
          >
            <div
              className="h-full rounded-full bg-ink transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, porcEscrutado))}%` }}
            />
          </div>
        </div>

        {!shouldPollResumen ? (
          <EstadoVacio titulo="Aún no hay resultados">
            Los primeros datos llegan a las 21:00, cuando cierran los colegios en Canarias.
            {process.env.NODE_ENV === "development" && (
              <>
                {" "}
                En local puedes arrancar con <code>LIVE_SOURCE=simulacion</code>.
              </>
            )}
          </EstadoVacio>
        ) : resumenQuery.isLoading ? (
          <Cargando etiqueta="Cargando escrutinio…" alto="h-48" />
        ) : resumenQuery.isError && !resumen ? (
          <EstadoError
            onReintentar={() => {
              void resumenQuery.refetch();
            }}
          >
            No llega el resumen del escrutinio. Se vuelve a intentar automáticamente.
          </EstadoError>
        ) : topPartidos.length === 0 ? (
          <EstadoVacio titulo="Escrutinio abierto">
            Todavía no hay mesas contabilizadas. Esperando los primeros datos…
          </EstadoVacio>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-ink-muted tabular-nums">
              Circunscripciones con datos: {provinciasConDatos} de{" "}
              {resumen?.circunscripciones.length ?? 52} · Participación:{" "}
              {formatPorcentaje(resumen?.nacional.participacion ?? 0)}
            </p>
            <ul aria-label="Escaños por partido" className="divide-y divide-line">
              {topPartidos.map((partido) => {
                const meta = resumen?.partidos[partido.agrupacion];
                return (
                  <li
                    key={partido.agrupacion}
                    className="flex items-center justify-between gap-4 py-2 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2 font-medium">
                      <span
                        aria-hidden="true"
                        className="inline-block size-3 shrink-0 rounded-full ring-1 ring-line"
                        style={{
                          backgroundColor: colorPartido(partido.agrupacion, meta?.color, tema),
                        }}
                      />
                      <span className="truncate">{meta?.siglas ?? partido.agrupacion}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-4 tabular-nums">
                      <span className="text-ink-muted">{formatPorcentaje(partido.porcentaje)}</span>
                      <span className="w-16 text-right font-semibold">{partido.escanos} esc.</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </Tarjeta>
  );
}
