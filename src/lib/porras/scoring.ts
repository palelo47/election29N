/**
 * Scoring de las porras (PR-07, implementado en PR-09).
 *
 * Gana quien tenga menos error total. El error total pesa al 50 %:
 * - el error del bloque de la derecha (|predicho − real| / real), y
 * - la media cuadrática (RMSE) del error por opción,
 * cada uno dividido entre el mayor de ese tipo entre los participantes de la porra.
 *
 * Especificación completa: docs/architecture/data-model.md, «Scoring de las porras».
 * Es una función pura: no lee Redis ni el directo.
 */

import { TIPOS_PORRA, type Participacion, type TipoPorra } from "./types";

/** Opciones que forman el bloque de la derecha en cada tipo. El resto es el otro bloque. */
export const BLOQUE_DERECHA: Readonly<Record<TipoPorra, readonly string[]>> = {
  espana: ["pp", "vox"],
  catalunya: ["pp", "vox", "junts"],
};

/** Peso de cada parte en el error total. */
export const PESOS_SCORING = { bloque: 0.5, partidos: 0.5 } as const;

/** Tolerancia para comparar errores en coma flotante (empates). */
const EPS = 1e-9;

export interface DetalleOpcion {
  predicho: number;
  real: number;
  /** predicho − real (positivo = se pasó). */
  diferencia: number;
}

export interface FilaClasificacion {
  participacionId: string;
  nombre: string;
  nota: string;
  creadaEn: string;
  /** 1 = primero. Los empates totales comparten puesto. */
  puesto: number;
  /** Escaños predichos para el bloque de la derecha. */
  derechaPredicha: number;
  /** |derechaPredicha − derechaReal|, en escaños. */
  errorBloqueEscanos: number;
  /** errorBloqueEscanos / derechaReal (0..∞); null si derechaReal = 0. Se muestra como %. */
  errorBloque: number | null;
  /** RMSE por opción, en escaños. */
  errorPartidos: number;
  /** Partes normalizadas entre 0 y 1. */
  nBloque: number;
  nPartidos: number;
  /** 0,5 · nBloque + 0,5 · nPartidos (0 = perfecto, 1 = el peor en todo). */
  errorTotal: number;
  /** 100 · (1 − errorTotal), con un decimal: lo que se enseña en pantalla. */
  puntos: number;
  /** Por `OpcionPorra.id`, en el orden del tipo. */
  porOpcion: Record<string, DetalleOpcion>;
}

export interface Clasificacion {
  tipo: TipoPorra;
  /** Resultado real usado, por `OpcionPorra.id`. */
  resultado: Record<string, number>;
  derechaReal: number;
  /** Ordenada de mejor a peor. */
  filas: FilaClasificacion[];
}

function sumaDerecha(tipo: TipoPorra, escanos: Record<string, number>): number {
  return BLOQUE_DERECHA[tipo].reduce((s, id) => s + (escanos[id] ?? 0), 0);
}

function normaliza(valor: number, maximo: number): number {
  return maximo > EPS ? valor / maximo : 0;
}

function iguales(a: number, b: number): boolean {
  return Math.abs(a - b) <= EPS;
}

/**
 * Clasificación de una porra frente al resultado real por opción (de `resultadoPorOpcion()`).
 * Las opciones que falten en `resultado` o en una participación cuentan como 0.
 */
export function calcularClasificacion(
  tipo: TipoPorra,
  participaciones: readonly Participacion[],
  resultado: Record<string, number>,
): Clasificacion {
  const def = TIPOS_PORRA[tipo];
  const real: Record<string, number> = Object.fromEntries(
    def.opciones.map((o) => [o.id, resultado[o.id] ?? 0]),
  );
  const derechaReal = sumaDerecha(tipo, real);

  const brutas = participaciones.map((p) => {
    const porOpcion: Record<string, DetalleOpcion> = {};
    let sumaCuadrados = 0;
    for (const o of def.opciones) {
      const predicho = p.escanos[o.id] ?? 0;
      const diferencia = predicho - real[o.id]!;
      porOpcion[o.id] = { predicho, real: real[o.id]!, diferencia };
      sumaCuadrados += diferencia * diferencia;
    }
    const derechaPredicha = sumaDerecha(tipo, p.escanos);
    const errorBloqueEscanos = Math.abs(derechaPredicha - derechaReal);
    return {
      p,
      porOpcion,
      derechaPredicha,
      errorBloqueEscanos,
      errorBloque: derechaReal > 0 ? errorBloqueEscanos / derechaReal : null,
      errorPartidos: Math.sqrt(sumaCuadrados / def.opciones.length),
    };
  });

  // Normalizar con la diferencia en escaños da lo mismo que con el %, porque derechaReal es
  // igual para todos, y además funciona cuando derechaReal = 0.
  const maxBloque = Math.max(0, ...brutas.map((b) => b.errorBloqueEscanos));
  const maxPartidos = Math.max(0, ...brutas.map((b) => b.errorPartidos));

  const conTotal = brutas.map((b) => {
    const nBloque = normaliza(b.errorBloqueEscanos, maxBloque);
    const nPartidos = normaliza(b.errorPartidos, maxPartidos);
    const errorTotal = PESOS_SCORING.bloque * nBloque + PESOS_SCORING.partidos * nPartidos;
    return { ...b, nBloque, nPartidos, errorTotal };
  });

  type Bruta = (typeof conTotal)[number];
  const compara = (a: Bruta, b: Bruta): number => {
    if (!iguales(a.errorTotal, b.errorTotal)) return a.errorTotal - b.errorTotal;
    if (!iguales(a.errorPartidos, b.errorPartidos)) return a.errorPartidos - b.errorPartidos;
    if (a.errorBloqueEscanos !== b.errorBloqueEscanos)
      return a.errorBloqueEscanos - b.errorBloqueEscanos;
    return Date.parse(a.p.creadaEn) - Date.parse(b.p.creadaEn);
  };
  conTotal.sort(compara);

  const filas: FilaClasificacion[] = [];
  conTotal.forEach((b, i) => {
    const anterior = i > 0 ? conTotal[i - 1]! : null;
    const puesto = anterior && compara(anterior, b) === 0 ? filas[i - 1]!.puesto : i + 1;
    filas.push({
      participacionId: b.p.id,
      nombre: b.p.nombre,
      nota: b.p.nota,
      creadaEn: b.p.creadaEn,
      puesto,
      derechaPredicha: b.derechaPredicha,
      errorBloqueEscanos: b.errorBloqueEscanos,
      errorBloque: b.errorBloque,
      errorPartidos: b.errorPartidos,
      nBloque: b.nBloque,
      nPartidos: b.nPartidos,
      errorTotal: b.errorTotal,
      puntos: Math.round((1 - b.errorTotal) * 1000) / 10,
      porOpcion: b.porOpcion,
    });
  });

  return { tipo, resultado: real, derechaReal, filas };
}
