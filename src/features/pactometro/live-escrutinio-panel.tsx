"use client";

import { useQuery } from "@tanstack/react-query";
import type { EstadoEnDirecto, ResumenEnDirecto } from "@/lib/sources";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

function formatMadridTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--:--";
  return new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Europe/Madrid",
  }).format(date);
}

export function LiveEscrutinioPanel() {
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
    return (
      <div className="rounded-lg border border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Conectando con la capa de ingesta…
      </div>
    );
  }

  if (estadoQuery.isError) {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        No se pudo consultar el estado del escrutinio. Se reintentará automáticamente.
      </div>
    );
  }

  const porcEscrutado = resumen?.nacional.porcEscrutado ?? estado?.porcEscrutado ?? 0;
  const totalEscanos = resumen?.nacional.partidos.reduce((sum, p) => sum + p.escanos, 0) ?? 0;
  const provinciasConDatos =
    resumen?.circunscripciones.filter((c) => c.porcEscrutado > 0).length ?? 0;
  const topPartidos =
    resumen?.nacional.partidos.filter((p) => p.escanos > 0 || p.porcentaje >= 1).slice(0, 10) ?? [];

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 p-5 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={
              estado?.modo === "simulacion"
                ? "rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
                : "rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
            }
          >
            {estado?.modo === "simulacion" ? "Modo simulación (2023)" : "Directo"}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Actualizado{" "}
            {formatMadridTime(resumen?.nacional.actualizadoEn ?? estado?.actualizadoEn ?? "")}
          </span>
        </div>
        <div className="text-sm font-semibold tabular-nums">
          {porcEscrutado.toFixed(2)} % escrutado · {totalEscanos} / 350 escaños
        </div>
      </div>

      <div
        role="progressbar"
        aria-label="Porcentaje escrutado"
        aria-valuenow={Math.round(porcEscrutado)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
      >
        <div
          className="h-full bg-slate-900 transition-all duration-300 dark:bg-slate-100"
          style={{ width: `${Math.min(100, Math.max(0, porcEscrutado))}%` }}
        />
      </div>

      {(estado?.stale || resumen?.stale) && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          Mostrando último dato bueno disponible (fuente oficial sin respuesta temporal).
        </p>
      )}

      {!shouldPollResumen ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          A la espera del cierre de colegios en Canarias (21:00). Para ver un escrutinio avanzar en
          local, arranca con <code>ELECTION_SIMULATION=true</code>.
        </p>
      ) : resumenQuery.isLoading ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Cargando escrutinio…</p>
      ) : topPartidos.length === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Escrutinio abierto (0 % contabilizado todavía). Esperando primeros datos de mesas…
        </p>
      ) : (
        <div className="space-y-2">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Circunscripciones con datos: {provinciasConDatos} /{" "}
            {resumen?.circunscripciones.length ?? 52}
            {" · "}Participación: {resumen?.nacional.participacion.toFixed(2)} %
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {topPartidos.map((partido) => {
              const meta = resumen?.partidos[partido.agrupacion];
              return (
                <li
                  key={partido.agrupacion}
                  className="flex items-center justify-between gap-4 py-2 text-sm"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: meta?.color ?? "#64748b" }}
                    />
                    {meta?.siglas ?? partido.agrupacion}
                  </span>
                  <span className="flex items-center gap-4 tabular-nums">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {partido.porcentaje.toFixed(2)} %
                    </span>
                    <span className="w-16 text-right font-semibold">{partido.escanos} esc.</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
