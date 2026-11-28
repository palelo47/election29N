import {
  getEstadoEnDirecto,
  getLiveStore,
  isSimulationEnabled,
  type EstadoEnDirecto,
  type LiveMeta,
  type LiveServiceDeps,
  type LiveStore,
  type OrigenDatos,
} from "@/lib/sources";

export interface LimiteFreeTier {
  id: string;
  servicio: "Vercel Hobby" | "Upstash Redis Free";
  metrica: string;
  limiteMensual: string;
  umbralAvisoPct: number;
  umbralCriticoPct: number;
  accionAviso: string;
  accionCritico: string;
  panelUrl: string;
}

export const VERCEL_PROJECT_SLUG = "srmisco-s-projects/election29n";

export const VERCEL_DASHBOARD_LINKS = {
  usage: `https://vercel.com/${VERCEL_PROJECT_SLUG}/usage`,
  logs: `https://vercel.com/${VERCEL_PROJECT_SLUG}/logs`,
  analytics: `https://vercel.com/${VERCEL_PROJECT_SLUG}/analytics`,
  deployments: `https://vercel.com/${VERCEL_PROJECT_SLUG}/deployments`,
  upstashConsole: "https://console.upstash.com/",
} as const;

export const FREE_TIER_LIMITS: readonly LimiteFreeTier[] = [
  {
    id: "vercel-edge-requests",
    servicio: "Vercel Hobby",
    metrica: "Edge Requests",
    limiteMensual: "~1.000.000 / mes",
    umbralAvisoPct: 60,
    umbralCriticoPct: 80,
    accionAviso: "Subir config:pollMs en Redis a 60000 ms (duplica el aforo de sesiones).",
    accionCritico: "Subir config:pollMs en Redis a 120000 ms y activar aviso de modo ahorro.",
    panelUrl: VERCEL_DASHBOARD_LINKS.usage,
  },
  {
    id: "vercel-bandwidth",
    servicio: "Vercel Hobby",
    metrica: "Fast Data Transfer (ancho de banda)",
    limiteMensual: "~100 GB / mes",
    umbralAvisoPct: 60,
    umbralCriticoPct: 80,
    accionAviso: "Verificar que /api/live/resumen pesa <= 15 KB gzip y sigue cacheado en CDN.",
    accionCritico: "Aumentar config:pollMs a 120000 ms y reducir peticiones de detalle municipal.",
    panelUrl: VERCEL_DASHBOARD_LINKS.usage,
  },
  {
    id: "vercel-function-invocations",
    servicio: "Vercel Hobby",
    metrica: "Invocaciones de funciones y CPU activa",
    limiteMensual: "~1.000.000 inv. / ~4 h CPU",
    umbralAvisoPct: 60,
    umbralCriticoPct: 80,
    accionAviso: "Revisar Cache-Control (s-maxage=30) y posibles misses por query params.",
    accionCritico: "Aumentar s-maxage o pasar a ingesta desde PC hacia Redis (Plan B).",
    panelUrl: VERCEL_DASHBOARD_LINKS.logs,
  },
  {
    id: "upstash-redis",
    servicio: "Upstash Redis Free",
    metrica: "Comandos y almacenamiento",
    limiteMensual: "~500.000 cmd/mes · 256 MB",
    umbralAvisoPct: 60,
    umbralCriticoPct: 80,
    accionAviso: "Revisar frecuencia de escrituras de ingesta y TTL de caché de la porra.",
    accionCritico: "Pausar recálculos frecuentes de clasificación y mantener solo snapshot live.",
    panelUrl: VERCEL_DASHBOARD_LINKS.upstashConsole,
  },
] as const;

export type SaludGlobal = "ok" | "degradado" | "simulacion";

export interface EstadoInterno {
  salud: SaludGlobal;
  generadoEn: string;
  datos: {
    modo: EstadoEnDirecto["modo"];
    origen: OrigenDatos;
    abierto: boolean;
    fase: number;
    version: number;
    pollMs: number;
    actualizadoEn: string;
    antiguedadSegundos: number | null;
    porcEscrutado?: number;
    stale: boolean;
    error: string | null;
  };
  almacenamiento: {
    tipo: "upstash-redis" | "memoria-local";
    configurado: boolean;
  };
  entorno: {
    vercelEnv: string;
    rama: string | null;
    commitSha: string | null;
    region: string | null;
    analyticsActivo: boolean;
  };
  freeTier: readonly LimiteFreeTier[];
  enlaces: typeof VERCEL_DASHBOARD_LINKS;
}

export interface BuildEstadoInternoDeps extends LiveServiceDeps {
  nowMs?: number;
}

export async function buildEstadoInterno(
  deps: BuildEstadoInternoDeps = {},
): Promise<EstadoInterno> {
  const env = deps.env ?? process.env;
  const nowMs = deps.nowMs ?? Date.now();
  const store: LiveStore = deps.store ?? getLiveStore(env);

  const [estado, meta]: [EstadoEnDirecto, LiveMeta | null] = await Promise.all([
    getEstadoEnDirecto({ ...deps, store, env }),
    store.getMeta(),
  ]);

  const simulacion = isSimulationEnabled(env) || estado.modo === "simulacion";
  const error = estado.error ?? meta?.error ?? null;
  const origen: OrigenDatos = simulacion ? "simulacion" : (meta?.origen ?? "vercel");

  const updatedMs = Date.parse(estado.actualizadoEn);
  const antiguedadSegundos =
    Number.isFinite(updatedMs) && !simulacion
      ? Math.max(0, Math.round((nowMs - updatedMs) / 1000))
      : null;

  const salud: SaludGlobal = simulacion
    ? "simulacion"
    : estado.stale || Boolean(error)
      ? "degradado"
      : "ok";

  const redisConfigurado = Boolean(
    (env.KV_REST_API_URL && env.KV_REST_API_TOKEN) ||
    (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN),
  );

  return {
    salud,
    generadoEn: new Date(nowMs).toISOString(),
    datos: {
      modo: estado.modo,
      origen,
      abierto: estado.abierto,
      fase: estado.fase,
      version: estado.version,
      pollMs: estado.pollMs,
      actualizadoEn: estado.actualizadoEn,
      antiguedadSegundos,
      ...(estado.porcEscrutado !== undefined ? { porcEscrutado: estado.porcEscrutado } : {}),
      stale: estado.stale,
      error,
    },
    almacenamiento: {
      tipo: redisConfigurado ? "upstash-redis" : "memoria-local",
      configurado: redisConfigurado,
    },
    entorno: {
      vercelEnv: env.VERCEL_ENV ?? env.NODE_ENV ?? "development",
      rama: env.VERCEL_GIT_COMMIT_REF ?? null,
      commitSha: env.VERCEL_GIT_COMMIT_SHA ? env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : null,
      region: env.VERCEL_REGION ?? null,
      analyticsActivo: true,
    },
    freeTier: FREE_TIER_LIMITS,
    enlaces: VERCEL_DASHBOARD_LINKS,
  };
}
