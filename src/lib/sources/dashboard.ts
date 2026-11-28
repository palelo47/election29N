/**
 * Datos de la portada (contrato DS-01, src/lib/dashboard/types.ts) a partir de resultados ya
 * normalizados. Lo usan el normalizador de la API oficial y el simulador, para que las dos
 * fuentes entreguen exactamente los mismos campos.
 */
import type { Escanos, Resultado } from "@/lib/electoral";
import { liderProvincia, type CabeceraDashboard } from "@/lib/dashboard/types";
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
