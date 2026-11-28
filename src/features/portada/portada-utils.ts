import type { GrupoHemicicloGrafico } from "@/components/graficos/hemiciclo-chart";
import { EQUIVALENCIA_2023 } from "@/lib/pactometro/types";
import { colorPartido, type Tema } from "@/lib/partidos/colores";
import { ordenarIdeologicamente } from "@/lib/partidos/orden";
import type { ModoFuente, ResumenEnDirecto } from "@/lib/sources/types";

/**
 * Clave para el orden ideológico: en directo las agrupaciones ya son las del 29N (11-26);
 * la simulación reproduce 2023 con sus agrupaciones (07-23), que se traducen a 2026.
 */
export function claveIdeologica(agrupacion: string, modo: ModoFuente): string {
  return modo === "simulacion" ? (EQUIVALENCIA_2023[agrupacion] ?? agrupacion) : agrupacion;
}

export interface PartidoCabecera {
  agrupacion: string;
  siglas: string;
  color: string;
  escanos: number;
  porcentaje: number;
}

/** Partidos con escaños, en orden ideológico (izquierda → derecha), con color por tema. */
export function partidosCabecera(resumen: ResumenEnDirecto, tema: Tema): PartidoCabecera[] {
  const porcentajes = new Map(resumen.nacional.partidos.map((p) => [p.agrupacion, p.porcentaje]));
  const conEscanos = Object.entries(resumen.cabecera.escanos)
    .filter(([, n]) => n > 0)
    .map(([agrupacion, escanos]) => {
      const meta = resumen.partidos[agrupacion];
      return {
        agrupacion,
        siglas: meta?.siglas ?? agrupacion,
        color: colorPartido(agrupacion, meta?.color, tema),
        escanos,
        porcentaje: porcentajes.get(agrupacion) ?? 0,
      };
    });
  return ordenarIdeologicamente(conEscanos, (p) => claveIdeologica(p.agrupacion, resumen.modo));
}

export function gruposHemiciclo(partidos: readonly PartidoCabecera[]): GrupoHemicicloGrafico[] {
  return partidos.map((p) => ({
    id: p.agrupacion,
    siglas: p.siglas,
    color: p.color,
    escanos: p.escanos,
    porcentaje: p.porcentaje,
  }));
}

/** Escaños ya asignados (para «303 de 350 asignados»). */
export function escanosAsignados(partidos: readonly Pick<PartidoCabecera, "escanos">[]): number {
  return partidos.reduce((s, p) => s + p.escanos, 0);
}
