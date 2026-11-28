"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Cargando,
  Cifra,
  EstadoError,
  Insignia,
  Tarjeta,
  UltimaActualizacion,
  type TonoInsignia,
} from "@/components/ui";
import type { EstadoInterno, SaludGlobal } from "@/lib/observability";

async function fetchEstadoInterno(): Promise<EstadoInterno> {
  const res = await fetch("/api/estado-interno", { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as EstadoInterno;
}

const BADGE_SALUD: Record<SaludGlobal, { label: string; tono: TonoInsignia }> = {
  ok: { label: "Operativo", tono: "bien" },
  simulacion: { label: "Simulación · 2023", tono: "neutro" },
  degradado: { label: "Degradado: último dato bueno", tono: "aviso" },
};

const NOMBRE_MODO: Record<string, string> = {
  directo: "Web oficial",
  simulacion: "Simulación",
};

const NOMBRE_ORIGEN: Record<string, string> = {
  vercel: "ingesta en Vercel",
  pc: "ingesta desde un PC",
  simulacion: "datos de 2023",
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
          <Insignia tono={badge.tono}>{badge.label}</Insignia>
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
        <div
          role="alert"
          className="space-y-1 rounded-lg border border-line bg-surface p-4 text-sm"
        >
          <Insignia tono="aviso">Último error de la fuente</Insignia>
          <p className="font-mono text-xs break-words text-ink-muted">{data.datos.error}</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra
          etiqueta="Fuente activa"
          valor={NOMBRE_MODO[data.datos.modo] ?? data.datos.modo}
          detalle={`${NOMBRE_ORIGEN[data.datos.origen] ?? data.datos.origen} · ${
            data.datos.abierto ? `fase ${data.datos.fase}, v${data.datos.version}` : "en espera"
          }`}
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

      <Tarjeta titulo="Umbrales del plan gratuito">
        {/* Móvil: una ficha por servicio. Desde sm: tabla. */}
        <ul className="divide-y divide-line sm:hidden">
          {data.freeTier.map((item) => (
            <li key={item.id} className="space-y-1 py-3 text-sm first:pt-0 last:pb-0">
              <p className="font-medium">
                {item.servicio} · {item.metrica}
              </p>
              <p className="text-ink-muted tabular-nums">Límite: {item.limiteMensual}</p>
              <p className="tabular-nums">
                <span className="font-medium text-warning-ink">Aviso {item.umbralAvisoPct} %</span>
                {" · "}
                <span className="font-semibold text-critical-ink">
                  Crítico {item.umbralCriticoPct} %
                </span>
              </p>
              <p className="text-xs text-ink-muted">
                <strong className="text-ink">Aviso:</strong> {item.accionAviso}
              </p>
              <p className="text-xs text-ink-muted">
                <strong className="text-ink">Crítico:</strong> {item.accionCritico}
              </p>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-ink-muted">
                <th className="py-2 pr-4 font-medium">Servicio</th>
                <th className="py-2 pr-4 font-medium">Métrica</th>
                <th className="py-2 pr-4 font-medium">Límite</th>
                <th className="py-2 pr-4 font-medium">Aviso</th>
                <th className="py-2 pr-4 font-medium">Crítico</th>
                <th className="py-2 font-medium">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.freeTier.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="py-3 pr-4 font-medium">{item.servicio}</td>
                  <td className="py-3 pr-4">{item.metrica}</td>
                  <td className="py-3 pr-4 tabular-nums">{item.limiteMensual}</td>
                  <td className="py-3 pr-4 font-medium text-warning-ink tabular-nums">
                    {item.umbralAvisoPct} %
                  </td>
                  <td className="py-3 pr-4 font-semibold text-critical-ink tabular-nums">
                    {item.umbralCriticoPct} %
                  </td>
                  <td className="py-3 text-xs text-ink-muted">
                    <div>
                      <strong className="text-ink">Aviso:</strong> {item.accionAviso}
                    </div>
                    <div className="mt-1">
                      <strong className="text-ink">Crítico:</strong> {item.accionCritico}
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
