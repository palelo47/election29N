import type { Escanos } from "./types";

/** Escaños del Congreso de los Diputados. */
export const ESCANOS_CONGRESO = 350;

/** Mayoría absoluta: la mitad más uno (176 de 350). */
export function mayoriaAbsoluta(total = ESCANOS_CONGRESO): number {
  return Math.floor(total / 2) + 1;
}

export const MAYORIA_ABSOLUTA_CONGRESO = mayoriaAbsoluta(ESCANOS_CONGRESO);

/** Escaños de un conjunto de partidos (claves ausentes cuentan como 0). */
export function sumaEscanos(escanos: Escanos, ids: readonly string[]): number {
  return [...new Set(ids)].reduce((s, id) => s + (escanos[id] ?? 0), 0);
}

export interface EvaluacionBloque {
  escanos: number;
  mayoria: number;
  tieneMayoriaAbsoluta: boolean;
  /** Escaños que faltan para la mayoría absoluta (0 si ya la tiene). */
  faltan: number;
  /** Escaños por encima de la mayoría absoluta (0 si no la tiene). */
  sobran: number;
}

/** Evalúa un bloque o coalición frente a la mayoría absoluta. */
export function evaluarBloque(
  escanos: Escanos,
  ids: readonly string[],
  total = ESCANOS_CONGRESO,
): EvaluacionBloque {
  const suma = sumaEscanos(escanos, ids);
  const mayoria = mayoriaAbsoluta(total);
  return {
    escanos: suma,
    mayoria,
    tieneMayoriaAbsoluta: suma >= mayoria,
    faltan: Math.max(0, mayoria - suma),
    sobran: Math.max(0, suma - mayoria),
  };
}

export interface Coalicion {
  ids: string[];
  escanos: number;
}

/**
 * Coaliciones mínimas que alcanzan la mayoría absoluta: si se quita cualquiera de sus
 * partidos, dejan de alcanzarla. Solo se consideran partidos con escaños y como mucho
 * `maxPartidos` por coalición. Ordenadas por número de partidos y luego por escaños (desc).
 */
export function coalicionesMinimas(
  escanos: Escanos,
  { maxPartidos = 4, total = ESCANOS_CONGRESO }: { maxPartidos?: number; total?: number } = {},
): Coalicion[] {
  const mayoria = mayoriaAbsoluta(total);
  const partidos = Object.entries(escanos)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const resultado: Coalicion[] = [];

  const explorar = (desde: number, ids: string[], suma: number) => {
    if (suma >= mayoria) {
      // Mínima: ningún miembro sobra.
      const minima = ids.every((id) => suma - (escanos[id] ?? 0) < mayoria);
      if (minima) resultado.push({ ids: [...ids], escanos: suma });
      return;
    }
    if (ids.length === maxPartidos) return;
    for (let i = desde; i < partidos.length; i++) {
      const [id, n] = partidos[i]!;
      explorar(i + 1, [...ids, id], suma + n);
    }
  };
  explorar(0, [], 0);

  return resultado.sort((a, b) => a.ids.length - b.ids.length || b.escanos - a.escanos);
}
