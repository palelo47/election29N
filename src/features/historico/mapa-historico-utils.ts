import { liderProvincia } from "@/lib/dashboard/types";
import type {
  CircunscripcionHistorica,
  ConvocatoriaIndice,
  LinajePartido,
  ResultadoConvocatoria,
} from "@/lib/historico/types";
import type { MetaPartido, ResumenCircunscripcion } from "@/lib/sources/types";

/**
 * Convierte el catálogo de linajes históricos al formato `MetaPartido` que consume `MapaProvincias`.
 * Mantiene siglas y colores propios de cada convocatoria histórica (HI-01).
 */
export function construirMetaPartidosHistoricos(
  linajes: Readonly<Record<string, LinajePartido>>,
): Record<string, MetaPartido> {
  const metas: Record<string, MetaPartido> = {};
  for (const [partidoId, linaje] of Object.entries(linajes)) {
    metas[partidoId] = {
      siglas: linaje.siglas,
      nombre: linaje.nombre,
      color: linaje.color,
    };
  }
  return metas;
}

/**
 * Adapta las 52 circunscripciones históricas al contrato `ResumenCircunscripcion` de `MapaProvincias`,
 * aplicando la misma regla de liderazgo (más escaños; desempate por % de voto) y opacidad del mapa.
 */
export function adaptarCircunscripcionesParaMapa(
  convocatoria: Pick<ResultadoConvocatoria, "circunscripciones">,
): ResumenCircunscripcion[] {
  return convocatoria.circunscripciones.map((c) => {
    const porcentajes: Record<string, number> = {};
    for (const p of c.partidos) {
      porcentajes[p.partidoId] = p.porcentaje;
    }
    const lider = liderProvincia(c.escanos, porcentajes);

    return {
      ambitoId: c.ambitoId,
      codigo: c.codigo,
      nombre: c.nombre,
      escanosEnJuego: c.escanosEnJuego,
      porcEscrutado: 100,
      participacion: c.participacion,
      lider,
      ganador: c.ganador,
      escanos: c.escanos,
      porcentajes,
    };
  });
}

export interface FilaPartidoProvinciaHistorica {
  partidoId: string;
  siglas: string;
  nombre: string;
  color: string | null;
  /** Nota de linaje solo si no es continuidad directa (p. ej. "Hoy: FA + Podemos + Compromís"). */
  etiquetaHoy: string | null;
  votos: number;
  porcentaje: number;
  escanos: number;
  /** Escaños de ese mismo partidoId en la convocatoria anterior en esta provincia; null si no concurrió. */
  escanosAnterior: number | null;
  /** Variación de escaños frente a la convocatoria anterior; null si no aplica. */
  variacionEscanos: number | null;
}

export interface DetalleProvinciaHistoricaData {
  ambitoId: string;
  codigo: string;
  nombre: string;
  escanosEnJuego: number;
  participacion: number;
  participacionAnterior: number | null;
  deltaParticipacion: number | null;
  votosValidos: number;
  partidos: FilaPartidoProvinciaHistorica[];
}

function buscarCircunscripcion(
  convocatoria: Pick<ResultadoConvocatoria, "circunscripciones"> | null,
  codigoOAmbito: string,
): CircunscripcionHistorica | null {
  if (!convocatoria) return null;
  return (
    convocatoria.circunscripciones.find(
      (c) => c.codigo === codigoOAmbito || c.ambitoId === codigoOAmbito,
    ) ?? null
  );
}

/**
 * Construye los datos del diálogo de detalle de una provincia histórica,
 * incluyendo la comparación de participación y escaños frente a la convocatoria anterior.
 */
export function construirDetalleProvinciaHistorica(
  convocatoria: ResultadoConvocatoria,
  anterior: ResultadoConvocatoria | null,
  codigoOAmbito: string,
  linajes: Readonly<Record<string, LinajePartido>>,
): DetalleProvinciaHistoricaData | null {
  const actual = buscarCircunscripcion(convocatoria, codigoOAmbito);
  if (!actual) return null;

  const previa = buscarCircunscripcion(anterior, actual.codigo);
  const participacionAnterior = previa ? previa.participacion : null;
  const deltaParticipacion =
    participacionAnterior !== null ? actual.participacion - participacionAnterior : null;

  const partidosPrevios = new Map(previa?.partidos.map((p) => [p.partidoId, p]) ?? []);

  const partidos: FilaPartidoProvinciaHistorica[] = actual.partidos.map((p) => {
    const linaje = linajes[p.partidoId];
    const previo = partidosPrevios.get(p.partidoId);
    const escanosAnterior = previa
      ? previo
        ? previo.escanos
        : (previa.escanos[p.partidoId] ?? null)
      : null;

    return {
      partidoId: p.partidoId,
      siglas: linaje?.siglas ?? p.partidoId.toUpperCase(),
      nombre: linaje?.nombre ?? p.partidoId,
      color: linaje?.color ?? null,
      etiquetaHoy:
        linaje && linaje.relacion2026.tipo !== "continuidad"
          ? linaje.relacion2026.etiquetaCorta
          : null,
      votos: p.votos,
      porcentaje: p.porcentaje,
      escanos: p.escanos,
      escanosAnterior,
      variacionEscanos: escanosAnterior !== null ? p.escanos - escanosAnterior : null,
    };
  });

  return {
    ambitoId: actual.ambitoId,
    codigo: actual.codigo,
    nombre: actual.nombre,
    escanosEnJuego: actual.escanosEnJuego,
    participacion: actual.participacion,
    participacionAnterior,
    deltaParticipacion,
    votosValidos: actual.votosValidos,
    partidos,
  };
}

/** Etiqueta corta de una convocatoria anterior para columnas «vs. 10N 2019». */
export function etiquetaConvocatoriaAnterior(
  anterior: Pick<ResultadoConvocatoria, "id" | "titulo"> | null,
  indice: readonly ConvocatoriaIndice[],
): string | null {
  if (!anterior) return null;
  const meta = indice.find((c) => c.id === anterior.id);
  return meta ? `${meta.etiquetaCorta} ${meta.anio}` : anterior.titulo;
}
