import type { Escanos } from "./types";

/** Umbral legal del Congreso: el 3 % de los votos válidos de la circunscripción (LOREG art. 163.1.a). */
export const UMBRAL_CONGRESO = 0.03;

export interface Candidatura {
  /** Clave con la que se devuelve el resultado (agrupación o código). */
  id: string;
  votos: number;
}

export interface OpcionesReparto {
  /**
   * Votos válidos de la circunscripción, incluido el voto en blanco: es la base del umbral.
   * Si se omite, se usa la suma de votos de las candidaturas (sin blancos).
   */
  votosValidos?: number;
  /** Fracción mínima de votos válidos para entrar en el reparto. Por defecto, 3 %. */
  umbral?: number;
}

/**
 * Reparto de escaños por D'Hondt en una circunscripción (LOREG art. 163).
 *
 * - Se excluyen las candidaturas por debajo del umbral.
 * - Cada escaño va al mayor cociente votos / (escaños ya obtenidos + 1).
 * - Empate de cocientes: gana la candidatura con más votos totales. Si también empatan
 *   (la ley lo resuelve por sorteo), gana la que aparece antes en la lista recibida.
 *
 * Devuelve escaños por `id` para todas las candidaturas recibidas (0 si no obtienen ninguno).
 */
export function repartoDHondt(
  candidaturas: readonly Candidatura[],
  escanos: number,
  opciones: OpcionesReparto = {},
): Escanos {
  if (!Number.isInteger(escanos) || escanos < 0) {
    throw new RangeError(`Número de escaños no válido: ${escanos}`);
  }
  const ids = new Set<string>();
  for (const c of candidaturas) {
    if (ids.has(c.id)) throw new Error(`Candidatura duplicada: ${c.id}`);
    if (!Number.isFinite(c.votos) || c.votos < 0) {
      throw new RangeError(`Votos no válidos para ${c.id}: ${c.votos}`);
    }
    ids.add(c.id);
  }

  const umbral = opciones.umbral ?? UMBRAL_CONGRESO;
  const base = opciones.votosValidos ?? candidaturas.reduce((s, c) => s + c.votos, 0);
  const minimo = umbral * base;

  const resultado: Escanos = {};
  for (const c of candidaturas) resultado[c.id] = 0;

  const enReparto = candidaturas
    .map((c, orden) => ({ ...c, orden }))
    .filter((c) => c.votos > 0 && c.votos >= minimo);
  if (enReparto.length === 0) return resultado;

  for (let n = 0; n < escanos; n++) {
    let mejor = enReparto[0]!;
    let mejorCociente = mejor.votos / (resultado[mejor.id]! + 1);
    for (let i = 1; i < enReparto.length; i++) {
      const c = enReparto[i]!;
      const cociente = c.votos / (resultado[c.id]! + 1);
      if (
        cociente > mejorCociente ||
        (cociente === mejorCociente &&
          (c.votos > mejor.votos || (c.votos === mejor.votos && c.orden < mejor.orden)))
      ) {
        mejor = c;
        mejorCociente = cociente;
      }
    }
    resultado[mejor.id]! += 1;
  }
  return resultado;
}

export interface Circunscripcion {
  id: string;
  escanos: number;
  votosValidos: number;
  candidaturas: readonly Candidatura[];
}

/**
 * Reparto completo: D'Hondt en cada circunscripción y suma por `id` de candidatura.
 * Sirve para proyectar el Congreso a partir de votos (por ejemplo, durante el escrutinio).
 */
export function repartoPorCircunscripciones(
  circunscripciones: readonly Circunscripcion[],
  umbral = UMBRAL_CONGRESO,
): { total: Escanos; porCircunscripcion: Record<string, Escanos> } {
  const porCircunscripcion: Record<string, Escanos> = {};
  const parciales: Escanos[] = [];
  for (const c of circunscripciones) {
    const reparto = repartoDHondt(c.candidaturas, c.escanos, {
      votosValidos: c.votosValidos,
      umbral,
    });
    porCircunscripcion[c.id] = reparto;
    parciales.push(reparto);
  }
  return { total: sumarEscanos(parciales), porCircunscripcion };
}

/** Suma varios repartos por clave, omitiendo las claves con 0 escaños. */
export function sumarEscanos(repartos: readonly Escanos[]): Escanos {
  const total: Escanos = {};
  for (const r of repartos) {
    for (const [id, n] of Object.entries(r)) {
      if (n > 0) total[id] = (total[id] ?? 0) + n;
    }
  }
  return total;
}
