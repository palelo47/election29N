"use client";

import { useQuery } from "@tanstack/react-query";
import { Cargando, Cifra, EstadoError, Tarjeta, UltimaActualizacion } from "@/components/ui";
import type { EstadoInterno, SaludGlobal } from "@/lib/observability";

async function fetchEstadoInterno(): Promise<EstadoInterno> {
  const res = await fetch("/api/estado-interno", { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as EstadoInterno;
}

const BADGE_SALUD: Record<SaludGlobal, { label: string; className: string }> = {
  ok: {
    label: "Operativo",
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  simulacion: {
    label: "Modo simulación",
    className: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  },
  degradado: {
    label: "Degradado (último dato bueno)",
    className: "bg-amber-500/20 text-amber-800 dark:text-amber-300",
  },
};

export function EstadoInternoPanel() {
  const query = useQuery<EstadoInterno>({
    queryKey: ["observability", "estado-interno"],
    queryFn: fetchEstadoInterno,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  if (query.isLoading) {
    return <Cargando etiqueta="Comprobando estado interno de ingesta y cuota…" />;
  }

  if (query.isError || !query.data) {
    return (
      <EstadoError
        titulo="No se pudo cargar el endpoint /api/estado-interno."
        onReintentar={() => {
          void query.refetch();
        }}
      />
    );
  }

  const data = query.data;
  const badge = BADGE_SALUD[data.salud];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}>
            {badge.label}
          </span>
          <UltimaActualizacion
            fecha={data.datos.actualizadoEn}
            porcEscrutado={data.datos.porcEscrutado}
            desactualizado={data.datos.stale}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            void query.refetch();
          }}
          className="rounded-md border border-line px-3 py-1.5 text-xs font-medium hover:bg-surface-2"
        >
          Actualizar ahora
        </button>
      </div>

      {data.datos.error && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <p className="font-semibold">Último error registrado en la fuente:</p>
          <p className="mt-1 font-mono text-xs">{data.datos.error}</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra
          etiqueta="Fuente activa"
          valor={`${data.datos.modo} (${data.datos.origen})`}
          detalle={
            data.datos.abierto
              ? `Fase ${data.datos.fase} · v${data.datos.version}`
              : "Cerrado / espera"
          }
        />
        <Cifra
          etiqueta="Polling cliente"
          valor={`${Math.round(data.datos.pollMs / 1000)} s`}
          detalle={`${data.datos.pollMs} ms`}
        />
        <Cifra
          etiqueta="Almacenamiento"
          valor={data.almacenamiento.tipo === "upstash-redis" ? "Upstash Redis" : "Memoria local"}
          detalle={
            data.almacenamiento.configurado
              ? "Credenciales REST activas"
              : "Sin KV_REST_API_URL (fallback local)"
          }
        />
        <Cifra
          etiqueta="Entorno"
          valor={data.entorno.vercelEnv}
          detalle={
            data.entorno.rama || data.entorno.commitSha
              ? `${data.entorno.rama ?? "-"} · ${data.entorno.commitSha ?? "-"}`
              : "Ejecución local"
          }
        />
      </div>

      <Tarjeta titulo="Paneles de observabilidad (Vercel + Upstash)">
        <div className="flex flex-wrap gap-2">
          <a
            href={data.enlaces.usage}
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2"
          >
            Vercel Usage (Edge Requests, Transfer, CPU) ↗
          </a>
          <a
            href={data.enlaces.logs}
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2"
          >
            Vercel Function Logs ↗
          </a>
          <a
            href={data.enlaces.analytics}
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2"
          >
            Vercel Web Analytics ↗
          </a>
          <a
            href={data.enlaces.upstashConsole}
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2"
          >
            Upstash Redis Console ↗
          </a>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Umbrales del plan gratuito (Free Tier)">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase text-ink-muted">
                <th className="py-2 pr-4">Servicio</th>
                <th className="py-2 pr-4">Métrica</th>
                <th className="py-2 pr-4">Límite ref.</th>
                <th className="py-2 pr-4">Aviso</th>
                <th className="py-2 pr-4">Crítico</th>
                <th className="py-2">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.freeTier.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="py-3 pr-4 font-medium">{item.servicio}</td>
                  <td className="py-3 pr-4">{item.metrica}</td>
                  <td className="py-3 pr-4 tabular-nums">{item.limiteMensual}</td>
                  <td className="py-3 pr-4 tabular-nums font-medium text-amber-700 dark:text-amber-300">
                    {item.umbralAvisoPct} %
                  </td>
                  <td className="py-3 pr-4 tabular-nums font-semibold text-red-700 dark:text-red-400">
                    {item.umbralCriticoPct} %
                  </td>
                  <td className="py-3 text-xs text-ink-muted">
                    <div>
                      <strong>Aviso:</strong> {item.accionAviso}
                    </div>
                    <div className="mt-1">
                      <strong>Crítico:</strong> {item.accionCritico}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>
    </div>
  );
}
