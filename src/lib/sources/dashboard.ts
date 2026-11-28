/**
 * Datos de la portada (contrato DS-01, src/lib/dashboard/types.ts) a partir de resultados ya
 * normalizados. Lo usan el normalizador de la API oficial y el simulador, para que las dos
 * fuentes entreguen exactamente los mismos campos.
 */
import type { Escanos, Resultado } from "@/lib/electoral";
import {
  liderProvincia,
  type CabeceraDashboard,
  type DetalleProvinciaDashboard,
  type ResultadoPartidoProvincia,
} from "@/lib/dashboard/types";
import type { ResumenCircunscripcion } from "./types";

export interface BaseCircunscripcion {
  ambitoId: string;
  codigo: string;
  nombre: string;
  /** Escaños que se reparten en la circunscripción en esta elección. */
  escanosEnJuego: number;
}

/** Una circunscripción del resumen desde su resultado normalizado. */
export function circunscripcionDesdeResultado(
  base: BaseCircunscripcion,
  res: Pick<Resultado, "porcEscrutado" | "participacion" | "partidos">,
): ResumenCircunscripcion {
  const escanos: Escanos = {};
  const porcentajes: Record<string, number> = {};
  for (const p of res.partidos) {
    if (p.escanos > 0) escanos[p.agrupacion] = p.escanos;
    if (p.votos > 0) porcentajes[p.agrupacion] = p.porcentaje;
  }
  const conVotos = res.partidos.filter((p) => p.votos > 0);
  const masVotado = [...conVotos].sort((a, b) => b.votos - a.votos)[0];
  const lider = conVotos.length > 0 ? liderProvincia(escanos, porcentajes) : null;

  return {
    ambitoId: base.ambitoId,
    codigo: base.codigo,
    nombre: base.nombre,
    escanosEnJuego: base.escanosEnJuego,
    porcEscrutado: res.porcEscrutado,
    participacion: res.porcEscrutado > 0 ? res.participacion : 0,
    ganador: masVotado?.agrupacion ?? null,
    lider,
    escanos,
    porcentajes,
  };
}

/** Cabecera de la portada: totales nacionales + circunscripciones con datos + participación 2023. */
export function cabeceraDesdeResumen(
  nacional: Pick<Resultado, "porcEscrutado" | "participacion" | "partidos" | "actualizadoEn">,
  anterior: Pick<Resultado, "participacion"> | null,
  circunscripciones: readonly Pick<ResumenCircunscripcion, "porcEscrutado">[],
): CabeceraDashboard {
  const escanos: Record<string, number> = {};
  for (const p of nacional.partidos) if (p.escanos > 0) escanos[p.agrupacion] = p.escanos;
  return {
    porcEscrutado: nacional.porcEscrutado,
    circunscripcionesConDatos: circunscripciones.filter((c) => c.porcEscrutado > 0).length,
    totalCircunscripciones: 52,
    participacion: nacional.participacion,
    participacion2023: anterior?.participacion ?? 0,
    escanos,
    actualizadoEn: nacional.actualizadoEn,
  };
}

/**
 * Detalle de provincia (contrato DS-01) a partir de los resultados actual y anterior (2023).
 * Ordenado por escaños y luego votos; incluye partidos con escaño o con ≥ 1 % del voto.
 */
export function detalleProvinciaDesdeAmbito(
  base: BaseCircunscripcion,
  actual: Pick<Resultado, "porcEscrutado" | "participacion" | "partidos" | "actualizadoEn">,
  anterior: Pick<Resultado, "participacion" | "partidos"> | null,
  /**
   * Agrupaciones de la convocatoria anterior que equivalen a una actual. Por defecto, la misma
   * clave (simulación: ambas son de 2023). Con datos reales del 29N, los códigos cambian
   * (PSOE es 1 en 2026 y 2 en 2023): pasa `agrupaciones2023De`.
   */
  equivalentesAnteriores: (agrupacion: string) => readonly string[] = (a) => [a],
): DetalleProvinciaDashboard {
  const antPorAgrup = new Map(
    (anterior?.partidos ?? []).map((p) => [
      p.agrupacion,
      { porcentaje: p.porcentaje, escanos: p.escanos },
    ]),
  );
  const previoDe = (agrupacion: string) => {
    const prev = equivalentesAnteriores(agrupacion)
      .map((a) => antPorAgrup.get(a))
      .filter((x): x is { porcentaje: number; escanos: number } => x !== undefined);
    if (prev.length === 0) return undefined;
    return {
      porcentaje: Math.round(prev.reduce((s, x) => s + x.porcentaje, 0) * 100) / 100,
      escanos: prev.reduce((s, x) => s + x.escanos, 0),
    };
  };

  const partidos: ResultadoPartidoProvincia[] = actual.partidos
    .filter((p) => p.escanos > 0 || p.porcentaje >= 1)
    .sort((a, b) => b.escanos - a.escanos || b.votos - a.votos)
    .map((p) => {
      const prev = previoDe(p.agrupacion);
      return {
        agrupacion: p.agrupacion,
        votos: p.votos,
        porcentaje: p.porcentaje,
        escanos: p.escanos,
        porcentaje2023: prev ? prev.porcentaje : null,
        escanos2023: prev ? prev.escanos : null,
      };
    });

  return {
    ambitoId: base.ambitoId,
    nombre: base.nombre,
    escanosEnJuego: base.escanosEnJuego,
    porcEscrutado: actual.porcEscrutado,
    participacion: actual.porcEscrutado > 0 ? actual.participacion : 0,
    participacion2023: anterior?.participacion ?? 0,
    partidos,
    actualizadoEn: actual.actualizadoEn,
  };
}
