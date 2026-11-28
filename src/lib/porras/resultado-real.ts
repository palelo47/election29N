/**
 * Resultado real de una porra a partir del directo (PR-10).
 *
 * Toma el mismo `ResumenEnDirecto` que la portada (`getResumenEnDirecto()`, con su almacén y
 * caché) y lo convierte en escaños por opción del tipo de porra con `resultadoPorOpcion()`:
 * - `espana`: los escaños nacionales;
 * - `catalunya`: la suma de Barcelona, Girona, Lleida y Tarragona.
 */

import {
  getResumenEnDirecto,
  simulateResumen,
  type LiveServiceDeps,
  type ResumenEnDirecto,
} from "@/lib/sources";
import { resultadoPorOpcion, type TipoPorra } from "./types";

/** Códigos INE de las circunscripciones de Cataluña. */
export const CIRCUNSCRIPCIONES_CATALUNYA = ["08", "17", "25", "43"] as const;

/**
 * La simulación reproduce el escrutinio de 2023 con las agrupaciones de 2023. Para que las
 * porras (que usan las de 2026) sumen bien en `dev:mock`, se traducen las que tienen
 * equivalente directo. Solo se aplica con `modo: "simulacion"`.
 */
export const EQUIVALENCIA_SIMULACION_2023_A_2026: Readonly<Record<string, string>> = {
  "5": "7", // PP
  "2": "1", // PSOE
  "6": "6", // VOX
  "10": "13", // SUMAR → Frente Amplio
  "50": "43", // ERC
  "57": "42", // Junts
};

export interface ResultadoRealPorra {
  tipo: TipoPorra;
  /** Escaños por `OpcionPorra.id`. */
  porOpcion: Record<string, number>;
  /** % escrutado del ámbito (en Catalunya, media de sus 4 provincias ponderada por escaños). */
  porcEscrutado: number;
  /** false mientras no hay escrutinio ni escaños asignados: no hay clasificación. */
  hayDatos: boolean;
  /** ISO 8601 del dato. */
  actualizadoEn: string;
  modo: ResumenEnDirecto["modo"];
  /** true si el directo sirve el último dato bueno por un fallo de la fuente. */
  stale: boolean;
}

function traducir(escanos: Record<string, number>, simulacion: boolean): Record<string, number> {
  if (!simulacion) return escanos;
  const out: Record<string, number> = {};
  for (const [agrupacion, n] of Object.entries(escanos)) {
    const clave = EQUIVALENCIA_SIMULACION_2023_A_2026[agrupacion] ?? `sim-${agrupacion}`;
    out[clave] = (out[clave] ?? 0) + n;
  }
  return out;
}

/** Función pura: resultado real de un tipo de porra a partir de un resumen ya leído. */
export function resultadoRealDesdeResumen(
  tipo: TipoPorra,
  resumen: ResumenEnDirecto,
): ResultadoRealPorra {
  const simulacion = resumen.modo === "simulacion";
  let escanos: Record<string, number>;
  let porcEscrutado: number;

  if (tipo === "espana") {
    escanos = resumen.cabecera.escanos;
    porcEscrutado = resumen.cabecera.porcEscrutado;
  } else {
    const codigos = new Set<string>(CIRCUNSCRIPCIONES_CATALUNYA);
    const provincias = resumen.circunscripciones.filter((c) => codigos.has(c.codigo));
    escanos = {};
    let peso = 0;
    let ponderado = 0;
    for (const c of provincias) {
      for (const [a, n] of Object.entries(c.escanos)) escanos[a] = (escanos[a] ?? 0) + n;
      peso += c.escanosEnJuego;
      ponderado += c.porcEscrutado * c.escanosEnJuego;
    }
    porcEscrutado = peso > 0 ? ponderado / peso : 0;
  }

  const porOpcion = resultadoPorOpcion(tipo, traducir(escanos, simulacion));
  const asignados = Object.values(porOpcion).reduce((s, n) => s + n, 0);

  return {
    tipo,
    porOpcion,
    porcEscrutado,
    hayDatos: porcEscrutado > 0 && asignados > 0,
    actualizadoEn: resumen.cabecera.actualizadoEn,
    modo: resumen.modo,
    stale: resumen.stale,
  };
}

/**
 * Interruptor para probar las porras con resultados simulados en `dev` y en local (PR-17),
 * aunque el resto de la app lea la fuente oficial. Nunca tiene efecto en producción.
 */
export function porrasResultadoSimulado(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.VERCEL_ENV?.trim().toLowerCase() === "production") return false;
  const raw = env.PORRAS_RESULTADO_SIMULADO?.trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes";
}

/**
 * % de escrutinio de la simulación de las porras (`PORRAS_RESULTADO_SIMULADO_PCT`, 0–100).
 * Por defecto 100: el resultado completo de la simulación, igual en todas las instancias.
 */
export function porcentajeSimuladoPorras(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = Number(env.PORRAS_RESULTADO_SIMULADO_PCT);
  return Number.isFinite(raw) && raw >= 0 && raw <= 100 ? raw : 100;
}

/** Lee el directo del Congreso (o la simulación) y devuelve el resultado real del tipo. */
export async function getResultadoRealPorra(
  tipo: TipoPorra,
  deps: LiveServiceDeps = {},
): Promise<ResultadoRealPorra> {
  const env = deps.env ?? process.env;
  if (porrasResultadoSimulado(env)) {
    const resumen = simulateResumen("congreso", { progressPct: porcentajeSimuladoPorras(env) });
    return resultadoRealDesdeResumen(tipo, resumen);
  }
  const resumen = await getResumenEnDirecto("congreso", deps);
  return resultadoRealDesdeResumen(tipo, resumen);
}
