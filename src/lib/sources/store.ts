import type { Eleccion } from "@/lib/electoral";
import { ESPANA_SCOPE_ID, type DetalleAmbito, type LiveMeta, type ResumenEnDirecto } from "./types";

export interface LiveStore {
  getResumen(eleccion: Eleccion): Promise<ResumenEnDirecto | null>;
  setResumen(eleccion: Eleccion, data: ResumenEnDirecto): Promise<void>;
  getDetalleAmbito(eleccion: Eleccion, scopeId: string): Promise<DetalleAmbito | null>;
  setDetalleAmbito(eleccion: Eleccion, scopeId: string, data: DetalleAmbito): Promise<void>;
  getMeta(): Promise<LiveMeta | null>;
  setMeta(meta: LiveMeta): Promise<void>;
  getPollMs(): Promise<number | null>;
  /** Cookie `aws-waf-token` vigente para la API oficial (la escribe `scripts/waf-proxy.mjs`). */
  getWafToken?(): Promise<string | null>;
}

/** Clave de Redis con el token del desafío AWS WAF de la web oficial. */
export const CLAVE_WAF_TOKEN = "config:wafToken";

/**
 * Almacén en memoria para desarrollo local sin credenciales de Redis (ver ADR 0005).
 */
export class MemoryLiveStore implements LiveStore {
  private readonly resumenes = new Map<string, ResumenEnDirecto>();
  private readonly detalles = new Map<string, DetalleAmbito>();
  private meta: LiveMeta | null = null;
  private pollMs: number | null = null;

  async getResumen(eleccion: Eleccion): Promise<ResumenEnDirecto | null> {
    return this.resumenes.get(`live:${eleccion}:${ESPANA_SCOPE_ID}`) ?? null;
  }

  async setResumen(eleccion: Eleccion, data: ResumenEnDirecto): Promise<void> {
    this.resumenes.set(`live:${eleccion}:${ESPANA_SCOPE_ID}`, data);
  }

  async getDetalleAmbito(eleccion: Eleccion, scopeId: string): Promise<DetalleAmbito | null> {
    return this.detalles.get(`live:${eleccion}:${scopeId}`) ?? null;
  }

  async setDetalleAmbito(eleccion: Eleccion, scopeId: string, data: DetalleAmbito): Promise<void> {
    this.detalles.set(`live:${eleccion}:${scopeId}`, data);
  }

  async getMeta(): Promise<LiveMeta | null> {
    return this.meta;
  }

  async setMeta(meta: LiveMeta): Promise<void> {
    this.meta = meta;
  }

  async getPollMs(): Promise<number | null> {
    return this.pollMs;
  }

  setPollMsForTest(pollMs: number | null): void {
    this.pollMs = pollMs;
  }

  private wafToken: string | null = null;

  async getWafToken(): Promise<string | null> {
    return this.wafToken;
  }

  setWafTokenForTest(token: string | null): void {
    this.wafToken = token;
  }
}

/**
 * Cliente HTTP ligero para Upstash Redis REST API (sin conexiones persistentes).
 * Usa las claves definidas en docs/architecture/data-model.md.
 */
class UpstashRestLiveStore implements LiveStore {
  private readonly url: string;
  private readonly token: string;

  constructor(url: string, token: string) {
    this.url = url.replace(/\/+$/, "");
    this.token = token;
  }

  private async command<T = unknown>(args: readonly (string | number)[]): Promise<T | null> {
    try {
      const response = await fetch(this.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(args),
        cache: "no-store",
        signal: AbortSignal.timeout(4_000),
      });
      if (!response.ok) return null;
      const payload = (await response.json()) as { result?: T };
      return payload.result ?? null;
    } catch {
      return null;
    }
  }

  private async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.command<string>(["GET", key]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async getResumen(eleccion: Eleccion): Promise<ResumenEnDirecto | null> {
    return this.getJson<ResumenEnDirecto>(`live:${eleccion}:${ESPANA_SCOPE_ID}`);
  }

  async setResumen(eleccion: Eleccion, data: ResumenEnDirecto): Promise<void> {
    await this.command(["SET", `live:${eleccion}:${ESPANA_SCOPE_ID}`, JSON.stringify(data)]);
  }

  async getDetalleAmbito(eleccion: Eleccion, scopeId: string): Promise<DetalleAmbito | null> {
    return this.getJson<DetalleAmbito>(`live:${eleccion}:${scopeId}`);
  }

  async setDetalleAmbito(eleccion: Eleccion, scopeId: string, data: DetalleAmbito): Promise<void> {
    await this.command(["SET", `live:${eleccion}:${scopeId}`, JSON.stringify(data)]);
  }

  async getMeta(): Promise<LiveMeta | null> {
    const raw = await this.command<string[]>(["HGETALL", "live:meta"]);
    if (!raw || raw.length === 0) return null;
    const map: Record<string, string> = {};
    for (let i = 0; i + 1 < raw.length; i += 2) {
      const k = raw[i];
      const v = raw[i + 1];
      if (k !== undefined && v !== undefined) map[k] = v;
    }
    if (!map.actualizadoEn || !map.origen) return null;
    return {
      actualizadoEn: map.actualizadoEn,
      origen: map.origen as LiveMeta["origen"],
      error: map.error || null,
    };
  }

  async setMeta(meta: LiveMeta): Promise<void> {
    await this.command([
      "HSET",
      "live:meta",
      "actualizadoEn",
      meta.actualizadoEn,
      "origen",
      meta.origen,
      "error",
      meta.error ?? "",
    ]);
  }

  async getPollMs(): Promise<number | null> {
    const raw = await this.command<string>(["GET", "config:pollMs"]);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 1_000 ? n : null;
  }

  async getWafToken(): Promise<string | null> {
    const raw = await this.command<string>(["GET", CLAVE_WAF_TOKEN]);
    return raw?.trim() || null;
  }
}

let cachedStore: LiveStore | null = null;

export function getLiveStore(env: Record<string, string | undefined> = process.env): LiveStore {
  if (cachedStore) return cachedStore;

  const restUrl = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
  const restToken = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;

  if (restUrl && restToken) {
    cachedStore = new UpstashRestLiveStore(restUrl, restToken);
  } else {
    cachedStore = new MemoryLiveStore();
  }
  return cachedStore;
}
