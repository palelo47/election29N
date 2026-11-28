import type { LinajePartido, ResultadoConvocatoria } from "@/lib/historico/types";
import { COLOR_OTROS, colorPartido, type Tema } from "@/lib/partidos/colores";

export const ID_RESTO = "resto";

export interface SerieEvolucion {
  id: string;
  siglas: string;
  color: string;
  /** [% escrutado, escaños] por corte. */
  puntos: [number, number][];
  /** Escaños en el último corte (100 %). */
  final: number;
}

/**
 * Series de la gráfica de evolución (diseño HI-01): los `maximo` partidos con más escaños al
 * final y una serie «Resto» con todos los demás, para no pasar de 5 líneas.
 */
export function seriesEvolucion(
  convocatoria: Pick<ResultadoConvocatoria, "evolucion">,
  linajes: Readonly<Record<string, LinajePartido>>,
  tema: Tema,
  maximo = 4,
): SerieEvolucion[] {
  const puntos = [...convocatoria.evolucion.puntos].sort(
    (a, b) => a.porcEscrutado - b.porcEscrutado,
  );
  if (puntos.length === 0) return [];
  const ultimo = puntos[puntos.length - 1]!;
  const ids = new Set(puntos.flatMap((p) => Object.keys(p.escanos)));
  const ranking = [...ids].sort(
    (a, b) => (ultimo.escanos[b] ?? 0) - (ultimo.escanos[a] ?? 0) || a.localeCompare(b),
  );
  const principales = ranking.slice(0, maximo).filter((id) => (ultimo.escanos[id] ?? 0) > 0);
  const resto = ranking.filter((id) => !principales.includes(id));

  const series: SerieEvolucion[] = principales.map((id) => {
    const l = linajes[id];
    return {
      id,
      siglas: l?.siglas ?? id,
      color: colorPartido(id, l?.color, tema),
      puntos: puntos.map((p) => [p.porcEscrutado, p.escanos[id] ?? 0]),
      final: ultimo.escanos[id] ?? 0,
    };
  });
  if (resto.length > 0) {
    const sumaResto = (p: (typeof puntos)[number]) =>
      resto.reduce((s, id) => s + (p.escanos[id] ?? 0), 0);
    series.push({
      id: ID_RESTO,
      siglas: "Resto",
      color: colorPartido(ID_RESTO, COLOR_OTROS, tema),
      puntos: puntos.map((p) => [p.porcEscrutado, sumaResto(p)]),
      final: sumaResto(ultimo),
    });
  }
  return series;
}

/** Filas de la tabla accesible: una por corte, con los escaños de cada serie. */
export function filasTablaEvolucion(
  series: readonly SerieEvolucion[],
  total = 350,
): { porcEscrutado: number; escanos: number[]; porAsignar: number }[] {
  const base = series[0]?.puntos ?? [];
  return base.map(([porc], i) => {
    const escanos = series.map((s) => s.puntos[i]?.[1] ?? 0);
    return {
      porcEscrutado: porc,
      escanos,
      porAsignar: Math.max(0, total - escanos.reduce((a, b) => a + b, 0)),
    };
  });
}
