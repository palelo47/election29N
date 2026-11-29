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
import type { DetalleAmbito, EstadoEnDirecto, OrigenDatos, ResumenEnDirecto } from "./types";

const DEFAULT_LIVE_POLL_MS = 30_000;
const CATALOG_CACHE_TTL_MS = 10 * 60 * 1_000;

/**
 * Un dato guardado en el almacén se considera al día si se escribió hace menos de esto, aunque
 * esta instancia no llegue a la fuente oficial: lo ha escrito otro ingestor (otra instancia, o
 * el PC del Plan B con `scripts/plan-b-ingesta.mjs`). Entonces se sirve como dato bueno, sin
 * marcarlo desactualizado ni pisar `live:meta` con el error de esta instancia.
 */
export const DATO_FRESCO_MS = 120_000;

export function esDatoFresco(iso: string | undefined | null, nowMs: number = Date.now()): boolean {
  const t = iso ? Date.parse(iso) : Number.NaN;
  return Number.isFinite(t) && nowMs - t >= -60_000 && nowMs - t < DATO_FRESCO_MS;
}

/** Quién escribe en el almacén: `pc` en el Plan B (`LIVE_INGEST_ORIGIN=pc`). */
function origenIngesta(env: Record<string, string | undefined>): OrigenDatos {
  return env.LIVE_INGEST_ORIGIN?.trim().toLowerCase() === "pc" ? "pc" : "vercel";
}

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
    const [meta, guardado] = await Promise.all([store.getMeta(), store.getResumen("congreso")]);
    // Sin getConfig no se sabe la fase, pero si hay resultados guardados la web los sigue
    // enseñando: con `abierto: false` la portada, el mapa y el pactómetro ni los pedirían.
    const fresco = Boolean(meta && !meta.error && esDatoFresco(meta.actualizadoEn));
    logWarn("live.estado.config_failed", {
      error: message,
      hayGuardado: Boolean(guardado),
      fresco,
    });
    return {
      abierto: Boolean(guardado),
      fase: 0,
      version: 0,
      pollMs: storePollMs ?? getConfiguredPollMs(env, DEFAULT_LIVE_POLL_MS),
      actualizadoEn: meta?.actualizadoEn ?? new Date().toISOString(),
      modo: "directo",
      stale: !fresco,
      ...(fresco ? {} : { error: message }),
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
        origen: origenIngesta(env),
        error: null,
      }),
    ]);

    return resumen;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const cached = await store.getResumen(eleccion);
    if (cached && esDatoFresco(cached.nacional.actualizadoEn)) {
      // Otro ingestor lo mantiene al día: es un dato bueno, no el último bueno.
      logWarn("live.resumen.fresh_from_store", { eleccion, error: message });
      return { ...cached, stale: false, error: undefined };
    }
    await store.setMeta({
      actualizadoEn: cached?.nacional.actualizadoEn ?? new Date().toISOString(),
      origen: origenIngesta(env),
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
    if (cached && esDatoFresco(cached.actual.actualizadoEn)) {
      logWarn("live.ambito.fresh_from_store", { eleccion, scopeId, error: message });
      return { ...cached, stale: false, error: undefined };
    }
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
