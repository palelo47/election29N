/**
 * Contrato de vista de la portada (dashboard general de la noche), cerrado en DS-01.
 *
 * Lo entrega /api/live/resumen (DS-02, datos reales; DS-03, simulación) y lo consumen la cabecera
 * (DS-04), el mapa (DS-05) y el modal de provincia (DS-06, con /api/live/ambito/[scopeId]).
 * Diseño: docs/architecture/design-system.md («Portada»).
 */

// ----------------------------------------------------------------------------- cabecera

export interface CabeceraDashboard {
  porcEscrutado: number;
  /** Circunscripciones con algún voto escrutado (0..52). */
  circunscripcionesConDatos: number;
  totalCircunscripciones: 52;
  /** % sobre el censo escrutado. */
  participacion: number;
  /** Participación final de 2023 en el mismo ámbito, para la variación. */
  participacion2023: number;
  /** Escaños por agrupación 11-26 (solo > 0). Ordénalos con ordenarIdeologicamente(). */
  escanos: Record<string, number>;
  /** ISO 8601 del dato. */
  actualizadoEn: string;
}

// ----------------------------------------------------------------------------- provincias (mapa y tabla)

export interface LiderProvincia {
  agrupacion: string;
  escanos: number;
  /** % sobre votos válidos de la provincia (lo que gradúa la opacidad). */
  porcentaje: number;
  /** true si otro partido tiene los mismos escaños (se desempató por votos). */
  empateEnEscanos: boolean;
}

export interface ProvinciaDashboard {
  /** scopeId de la API; coincide con `properties.name` del TopoJSON de provincias. */
  ambitoId: string;
  /** Código INE de 2 cifras. */
  codigo: string;
  nombre: string;
  escanosEnJuego: number;
  porcEscrutado: number;
  participacion: number;
  /** null mientras la provincia no tiene votos escrutados. */
  lider: LiderProvincia | null;
  /** Escaños por agrupación (solo > 0). */
  escanos: Record<string, number>;
}

// ----------------------------------------------------------------------------- modal de provincia

export interface ResultadoPartidoProvincia {
  agrupacion: string;
  votos: number;
  porcentaje: number;
  escanos: number;
  /** Mismo partido (por agrupación o enfrentamiento de la API) en 2023; null si no se presentó. */
  porcentaje2023: number | null;
  escanos2023: number | null;
}

/** Lo que pinta el modal o la hoja inferior de una provincia. */
export interface DetalleProvinciaDashboard {
  ambitoId: string;
  nombre: string;
  escanosEnJuego: number;
  porcEscrutado: number;
  participacion: number;
  participacion2023: number;
  /** Ordenados por escaños y luego votos; incluye partidos sin escaño con ≥ 1 % del voto. */
  partidos: ResultadoPartidoProvincia[];
  actualizadoEn: string;
}

// ----------------------------------------------------------------------------- reglas

/**
 * Partido que manda en una provincia: el de más escaños; si empatan en escaños, el de más votos
 * (porcentaje); si también empatan, el primero por código (estable). Sin votos → null.
 */
export function liderProvincia(
  escanos: Readonly<Record<string, number>>,
  porcentajes: Readonly<Record<string, number>>,
): LiderProvincia | null {
  const candidatos = Object.keys({ ...escanos, ...porcentajes }).filter(
    (a) => (porcentajes[a] ?? 0) > 0 || (escanos[a] ?? 0) > 0,
  );
  if (candidatos.length === 0) return null;
  candidatos.sort(
    (a, b) =>
      (escanos[b] ?? 0) - (escanos[a] ?? 0) ||
      (porcentajes[b] ?? 0) - (porcentajes[a] ?? 0) ||
      a.localeCompare(b),
  );
  const ganador = candidatos[0]!;
  const segundo = candidatos[1];
  const escGanador = escanos[ganador] ?? 0;
  return {
    agrupacion: ganador,
    escanos: escGanador,
    porcentaje: porcentajes[ganador] ?? 0,
    empateEnEscanos:
      segundo !== undefined && escGanador > 0 && (escanos[segundo] ?? 0) === escGanador,
  };
}

/**
 * Escala de opacidad del mapa: 4 escalones según el % de voto del partido que manda.
 * Escalones discretos (no continuos) para que la leyenda se lea y los tonos se distingan.
 */
export const ESCALA_OPACIDAD = [
  { desde: 0, hasta: 30, opacidad: 0.4, etiqueta: "< 30 %" },
  { desde: 30, hasta: 40, opacidad: 0.6, etiqueta: "30–40 %" },
  { desde: 40, hasta: 50, opacidad: 0.8, etiqueta: "40–50 %" },
  { desde: 50, hasta: 101, opacidad: 1, etiqueta: "≥ 50 %" },
] as const;

export function opacidadPorVoto(porcentaje: number): number {
  const tramo = ESCALA_OPACIDAD.find((t) => porcentaje >= t.desde && porcentaje < t.hasta);
  return tramo?.opacidad ?? ESCALA_OPACIDAD[0].opacidad;
}

/** Circunscripciones con datos: las que tienen algún voto escrutado. */
export function contarConDatos(
  provincias: readonly Pick<ProvinciaDashboard, "porcEscrutado">[],
): number {
  return provincias.filter((p) => p.porcEscrutado > 0).length;
}
