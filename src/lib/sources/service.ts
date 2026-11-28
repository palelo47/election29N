import type { Eleccion } from "@/lib/electoral";
import { logError, logWarn } from "@/lib/observability/logger";
import { buildCatalogoPartidos, normalizeDetalleAmbito, normalizeResumen } from "./normalizer";
import {
  fetchDetalleAmbitoOficial,
  fetchPartidosColorAgrup,
  fetchResumenOficial,
  fetchWebConfig,
  type OfficialClientOptions,
} from "./official-client";
import type { RawPartidosColorAgrup } from "./schemas";
import {
  getSimulationConfig,
  isSimulationEnabled,
  simulateDetalleAmbito,
  simulateEstado,
  simulateResumen,
  type SimulateOptions,
} from "./simulator";
import { getLiveStore, type LiveStore } from "./store";
import type { DetalleAmbito, EstadoEnDirecto, ResumenEnDirecto } from "./types";

const DEFAULT_LIVE_POLL_MS = 30_000;
const CATALOG_CACHE_TTL_MS = 10 * 60 * 1_000;

let cachedRawPartidos: { data: RawPartidosColorAgrup; fetchedAt: number } | null = null;

export interface LiveServiceDeps {
  store?: LiveStore;
  client?: OfficialClientOptions;
  env?: Record<string, string | undefined>;
  simulation?: SimulateOptions;
}

function getConfiguredPollMs(env: Record<string, string | undefined>, fallbackMs: number): number {
  const raw = Number(env.LIVE_POLL_MS);
  return Number.isFinite(raw) && raw >= 5_000 ? raw : fallbackMs;
}

async function getRawPartidosCached(
  client?: OfficialClientOptions,
): Promise<RawPartidosColorAgrup> {
  const now = Date.now();
  if (cachedRawPartidos && now - cachedRawPartidos.fetchedAt < CATALOG_CACHE_TTL_MS) {
    return cachedRawPartidos.data;
  }
  const data = await fetchPartidosColorAgrup(client);
  cachedRawPartidos = { data, fetchedAt: now };
  return data;
}

export function clearCatalogCacheForTest(): void {
  cachedRawPartidos = null;
}

export async function getEstadoEnDirecto(deps: LiveServiceDeps = {}): Promise<EstadoEnDirecto> {
  const env = deps.env ?? process.env;
  if (isSimulationEnabled(env)) {
    return simulateEstado({
      ...deps.simulation,
      config: deps.simulation?.config ?? getSimulationConfig(env),
    });
  }

  const store = deps.store ?? getLiveStore(env);
  const storePollMs = await store.getPollMs();

  try {
    const config = await fetchWebConfig(deps.client);
    const pollMs = storePollMs ?? getConfiguredPollMs(env, config.polling.interval_MS);
    const meta = await store.getMeta();

    return {
      abierto: config.isOpen,
      fase: config.numeroDeFase,
      version: config.version,
      pollMs,
      actualizadoEn: meta?.actualizadoEn ?? new Date().toISOString(),
      modo: "directo",
      stale: Boolean(meta?.error),
      ...(meta?.error ? { error: meta.error } : {}),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const meta = await store.getMeta();
    return {
      abierto: false,
      fase: 0,
      version: 0,
      pollMs: storePollMs ?? getConfiguredPollMs(env, DEFAULT_LIVE_POLL_MS),
      actualizadoEn: meta?.actualizadoEn ?? new Date().toISOString(),
      modo: "directo",
      stale: true,
      error: message,
    };
  }
}

export async function getResumenEnDirecto(
  eleccion: Eleccion = "congreso",
  deps: LiveServiceDeps = {},
): Promise<ResumenEnDirecto> {
  const env = deps.env ?? process.env;
  if (isSimulationEnabled(env)) {
    return simulateResumen(eleccion, {
      ...deps.simulation,
      config: deps.simulation?.config ?? getSimulationConfig(env),
    });
  }

  const store = deps.store ?? getLiveStore(env);

  try {
    const [rawScope, rawPartidos] = await Promise.all([
      fetchResumenOficial(eleccion, deps.client),
      getRawPartidosCached(deps.client),
    ]);

    const convocatoriaActual = rawScope.scope.convocatoria || "11-26";
    const convocatoriaAnt = rawScope.scope.escrutinioAnt?.[0]?.convocatoria ?? "07-23";
    const catalogoActual = buildCatalogoPartidos(rawPartidos, eleccion, convocatoriaActual);
    const catalogoAnt = buildCatalogoPartidos(rawPartidos, eleccion, convocatoriaAnt);

    const resumen = normalizeResumen(rawScope, catalogoActual, catalogoAnt, {
      eleccion,
      source: "pro",
      actualizadoEn: new Date().toISOString(),
      modo: "directo",
    });

    await Promise.all([
      store.setResumen(eleccion, resumen),
      store.setMeta({
        actualizadoEn: resumen.nacional.actualizadoEn,
        origen: "vercel",
        error: null,
      }),
    ]);

    return resumen;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const cached = await store.getResumen(eleccion);
    await store.setMeta({
      actualizadoEn: cached?.nacional.actualizadoEn ?? new Date().toISOString(),
      origen: "vercel",
      error: message,
    });

    if (cached) {
      logWarn("live.resumen.stale_fallback", { eleccion, error: message });
      return {
        ...cached,
        stale: true,
        error: message,
      };
    }

    logError("live.resumen.failed_no_cache", { eleccion, error: message });
    throw err;
  }
}

export async function getDetalleAmbito(
  scopeId: string,
  eleccion: Eleccion = "congreso",
  deps: LiveServiceDeps = {},
): Promise<DetalleAmbito | null> {
  const env = deps.env ?? process.env;
  if (isSimulationEnabled(env)) {
    return simulateDetalleAmbito(scopeId, eleccion, {
      ...deps.simulation,
      config: deps.simulation?.config ?? getSimulationConfig(env),
    });
  }

  const store = deps.store ?? getLiveStore(env);

  try {
    const [rawScope, rawPartidos] = await Promise.all([
      fetchDetalleAmbitoOficial(scopeId, eleccion, deps.client),
      getRawPartidosCached(deps.client),
    ]);

    const convocatoriaActual = rawScope.scope.convocatoria || "11-26";
    const convocatoriaAnt = rawScope.scope.escrutinioAnt?.[0]?.convocatoria ?? "07-23";
    const catalogoActual = buildCatalogoPartidos(rawPartidos, eleccion, convocatoriaActual);
    const catalogoAnt = buildCatalogoPartidos(rawPartidos, eleccion, convocatoriaAnt);

    const detalle = normalizeDetalleAmbito(rawScope, catalogoActual, catalogoAnt, {
      eleccion,
      source: "pro",
      actualizadoEn: new Date().toISOString(),
      modo: "directo",
    });

    await store.setDetalleAmbito(eleccion, scopeId, detalle);
    return detalle;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const cached = await store.getDetalleAmbito(eleccion, scopeId);
    if (cached) {
      logWarn("live.resumen.stale_fallback", { eleccion, error: message });
      return {
        ...cached,
        stale: true,
        error: message,
      };
    }

    logError("live.resumen.failed_no_cache", { eleccion, error: message });
    throw err;
  }
}
