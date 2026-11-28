import {
  agruparComoHoy,
  type LinajePartido,
  type ResultadoConvocatoria,
  type TipoRelacionLinaje,
} from "@/lib/historico/types";
import { COLOR_OTROS, colorPartido, type Tema } from "@/lib/partidos/colores";

export type VistaHemiciclo = "entonces" | "hoy";

export interface ConstituyenteGrupo {
  partidoId: string;
  siglas: string;
  escanos: number;
}

export interface GrupoHemiciclo {
  id: string;
  siglas: string;
  nombre: string;
  escanos: number;
  votos?: number;
  porcentaje?: number;
  color: string;
  ordenHemiciclo: number;
  tipoRelacion: TipoRelacionLinaje;
  etiquetaHoy: string;
  detalleRelacion?: string;
  constituyentes: ConstituyenteGrupo[];
}

/**
 * Construye los grupos parlamentarios tal como se presentaron en la convocatoria seleccionada,
 * ordenados de izquierda a derecha por `ordenHemiciclo`.
 */
export function construirGruposEntonces(
  convocatoria: ResultadoConvocatoria,
  linajes: Readonly<Record<string, LinajePartido>>,
  tema: Tema,
): GrupoHemiciclo[] {
  return convocatoria.partidos
    .filter((p) => p.escanos > 0)
    .map((p) => {
      const l = linajes[p.partidoId];
      const siglas = l?.siglas ?? p.partidoId.toUpperCase();
      return {
        id: p.partidoId,
        siglas,
        nombre: l?.nombre ?? siglas,
        escanos: p.escanos,
        votos: p.votos,
        porcentaje: p.porcentaje,
        color: colorPartido(p.partidoId, l?.color, tema),
        ordenHemiciclo: l?.ordenHemiciclo ?? 999,
        tipoRelacion: l?.relacion2026.tipo ?? "sin_equivalente",
        etiquetaHoy: l?.relacion2026.etiquetaCorta ?? "Sin equivalente en 2026",
        detalleRelacion: l?.relacion2026.detalle,
        constituyentes: [{ partidoId: p.partidoId, siglas, escanos: p.escanos }],
      };
    })
    .sort((a, b) => a.ordenHemiciclo - b.ordenHemiciclo || b.escanos - a.escanos);
}

/**
 * Construye los grupos de la vista «Agrupado como hoy», sumando candidaturas históricas que
 * comparten equivalencia en 2026 (vía `agruparComoHoy`) y manteniendo el orden parlamentario
 * de izquierda a derecha.
 */
export function construirGruposComoHoy(
  convocatoria: ResultadoConvocatoria,
  linajes: Readonly<Record<string, LinajePartido>>,
  tema: Tema,
): GrupoHemiciclo[] {
  const agrupados = agruparComoHoy(convocatoria.partidos, linajes);
  const porId = new Map(convocatoria.partidos.map((p) => [p.partidoId, p]));

  return agrupados
    .map((g) => {
      const constituyentes: ConstituyenteGrupo[] = g.partidos
        .map((pid) => ({
          partidoId: pid,
          siglas: linajes[pid]?.siglas ?? pid.toUpperCase(),
          escanos: porId.get(pid)?.escanos ?? 0,
        }))
        .sort((a, b) => b.escanos - a.escanos);

      const principal = constituyentes[0];
      const linajePrincipal = principal ? linajes[principal.partidoId] : undefined;
      const esSinEquivalente = g.clave === "sin-equivalente";
      const siglasLimpias = esSinEquivalente
        ? "Sin equivalente"
        : g.etiqueta.replace(/^Hoy:\s*/i, "");

      // Orden parlamentario: media ponderada o posición del constituyente principal; sin equivalente al final del bloque central
      const ordenHemiciclo = esSinEquivalente
        ? 23.5
        : Math.min(...g.partidos.map((pid) => linajes[pid]?.ordenHemiciclo ?? 999));

      const colorBase = esSinEquivalente ? COLOR_OTROS : linajePrincipal?.color;

      return {
        id: g.clave,
        siglas: siglasLimpias,
        nombre: esSinEquivalente ? "Sin candidatura equivalente en 2026" : g.etiqueta,
        escanos: g.escanos,
        color: colorPartido(esSinEquivalente ? "sin-equivalente" : g.clave, colorBase, tema),
        ordenHemiciclo,
        tipoRelacion: esSinEquivalente
          ? "sin_equivalente"
          : (linajePrincipal?.relacion2026.tipo ?? "continuidad"),
        etiquetaHoy: g.etiqueta,
        detalleRelacion:
          constituyentes.length > 1
            ? `Suma en ${convocatoria.fecha.slice(0, 4)}: ${constituyentes.map((c) => `${c.siglas} (${c.escanos})`).join(" + ")}.`
            : linajePrincipal?.relacion2026.detalle,
        constituyentes,
      };
    })
    .sort((a, b) => a.ordenHemiciclo - b.ordenHemiciclo || b.escanos - a.escanos);
}

/**
 * Redacta una breve explicación contextual de los rebrandings, alianzas y escisiones de la
 * convocatoria seleccionada para acompañar la vista «Agrupado como hoy».
 */
export function resumenReagrupacionTexto(
  convocatoria: ResultadoConvocatoria,
  linajes: Readonly<Record<string, LinajePartido>>,
): string {
  const anio = convocatoria.fecha.slice(0, 4);
  const cambios: string[] = [];

  for (const p of convocatoria.partidos) {
    if (p.escanos <= 0) continue;
    const l = linajes[p.partidoId];
    if (!l || l.relacion2026.tipo === "continuidad") continue;
    if (l.relacion2026.tipo === "sin_equivalente") continue;
    cambios.push(`${l.siglas} → ${l.relacion2026.etiquetaCorta.replace(/^Hoy:\s*/i, "")}`);
  }

  const sinEq = convocatoria.partidos
    .filter((p) => p.escanos > 0 && linajes[p.partidoId]?.relacion2026.tipo === "sin_equivalente")
    .map((p) => linajes[p.partidoId]?.siglas ?? p.partidoId.toUpperCase());

  const partes: string[] = [
    `Suma los escaños de ${anio} según el partido o coalición que los representa en 2026.`,
  ];
  if (cambios.length > 0) {
    partes.push(`Equivalencias: ${cambios.slice(0, 4).join("; ")}.`);
  }
  if (sinEq.length > 0) {
    partes.push(`Sin candidatura en 2026: ${sinEq.join(", ")}.`);
  }
  return partes.join(" ");
}
