import {
  MAYORIA_ABSOLUTA,
  variacionEscanos,
  type ConvocatoriaIndice,
  type IdConvocatoria,
  type LinajePartido,
  type ResultadoConvocatoria,
  type TipoRelacionLinaje,
} from "@/lib/historico/types";

export interface ResumenMayoria {
  partidoId: string;
  siglas: string;
  escanos: number;
  faltaParaMayoria: number;
  tieneMayoriaAbsoluta: boolean;
}

export interface FilaPartidoHistorico {
  partidoId: string;
  siglas: string;
  nombre: string;
  color: string;
  escanos: number;
  votos: number;
  porcentaje: number;
  variacion: number | null;
  tieneAnterior: boolean;
  etiquetaHoy: string;
  tipoRelacion: TipoRelacionLinaje;
  detalleRelacion?: string;
}

export interface DeltaParticipacion {
  delta: number;
  etiquetaAnterior: string;
}

/**
 * Resuelve la convocatoria inicial a partir de `?eleccion=`.
 * Si falta o no existe en el índice, devuelve la más reciente.
 */
export function resolverConvocatoriaInicial(
  paramEleccion: string | null | undefined,
  convocatorias: readonly ConvocatoriaIndice[],
): IdConvocatoria {
  if (paramEleccion) {
    const match = convocatorias.find((c) => c.id === paramEleccion);
    if (match) return match.id;
  }
  const primera = convocatorias[0];
  if (!primera) {
    throw new Error("El índice de convocatorias históricas está vacío.");
  }
  return primera.id;
}

/**
 * Calcula la referencia de la fuerza ganadora frente a la mayoría absoluta (176 escaños).
 */
export function resumenMayoria(
  convocatoria: ResultadoConvocatoria,
  linajes: Readonly<Record<string, LinajePartido>>,
): ResumenMayoria | null {
  const ganador = [...convocatoria.partidos].sort(
    (a, b) => b.escanos - a.escanos || b.votos - a.votos,
  )[0];
  if (!ganador) return null;
  const linaje = linajes[ganador.partidoId];
  const faltaParaMayoria = Math.max(0, MAYORIA_ABSOLUTA - ganador.escanos);
  return {
    partidoId: ganador.partidoId,
    siglas: linaje?.siglas ?? ganador.partidoId.toUpperCase(),
    escanos: ganador.escanos,
    faltaParaMayoria,
    tieneMayoriaAbsoluta: ganador.escanos >= MAYORIA_ABSOLUTA,
  };
}

/**
 * Variación de participación en puntos porcentuales respecto a la convocatoria anterior.
 */
export function calcularDeltaParticipacion(
  convocatoria: ResultadoConvocatoria,
  anterior: ResultadoConvocatoria | null,
  indice: readonly ConvocatoriaIndice[],
): DeltaParticipacion | null {
  if (!anterior) return null;
  const metaAnt = indice.find((c) => c.id === anterior.id);
  const etiquetaAnterior = metaAnt ? `${metaAnt.etiquetaCorta} ${metaAnt.anio}` : anterior.id;
  return {
    delta:
      Math.round((convocatoria.totales.participacion - anterior.totales.participacion) * 100) / 100,
    etiquetaAnterior,
  };
}

/**
 * Construye las filas de la tabla accesible de partidos con variación y equivalencia con 2026.
 */
export function construirFilasTabla(
  convocatoria: ResultadoConvocatoria,
  anterior: ResultadoConvocatoria | null,
  linajes: Readonly<Record<string, LinajePartido>>,
  { soloConEscanos = true }: { soloConEscanos?: boolean } = {},
): FilaPartidoHistorico[] {
  const filtrados = soloConEscanos
    ? convocatoria.partidos.filter((p) => p.escanos > 0)
    : convocatoria.partidos;

  return [...filtrados]
    .sort((a, b) => b.escanos - a.escanos || b.votos - a.votos)
    .map((p) => {
      const linaje = linajes[p.partidoId];
      const variacion = variacionEscanos(
        p.partidoId,
        convocatoria.partidos,
        anterior?.partidos ?? null,
      );
      const etiquetaBruta = linaje?.relacion2026.etiquetaCorta ?? "Sin equivalente en 2026";
      return {
        partidoId: p.partidoId,
        siglas: linaje?.siglas ?? p.partidoId.toUpperCase(),
        nombre: linaje?.nombre ?? p.partidoId,
        color: linaje?.color ?? "#8c8c8c",
        escanos: p.escanos,
        votos: p.votos,
        porcentaje: p.porcentaje,
        variacion,
        tieneAnterior: anterior !== null,
        etiquetaHoy: etiquetaBruta.replace(/^Hoy:\s*/i, ""),
        tipoRelacion: linaje?.relacion2026.tipo ?? "sin_equivalente",
        detalleRelacion: linaje?.relacion2026.detalle,
      };
    });
}
