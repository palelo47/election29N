/**
 * Geometría del hemiciclo: dónde va cada escaño. Función pura, sin librería de gráficos, para
 * usarla igual en ECharts (HI-05, pactómetro) y en SVG.
 *
 * Coordenadas en un semicírculo de radio exterior 1 centrado en (0, 0), con y hacia arriba.
 * Los escaños se ordenan por ángulo de izquierda (π) a derecha (0), así que asignar partidos
 * en orden de `ordenHemiciclo` produce las cuñas habituales del Congreso.
 */

export interface PosicionEscano {
  x: number;
  y: number;
  /** 0 = fila interior. */
  fila: number;
  /** Radianes, de π (izquierda) a 0 (derecha). */
  angulo: number;
}

export interface OpcionesHemiciclo {
  /** Número de filas; por defecto, 8 para 350 escaños (lo que da puntos legibles a 390 px). */
  filas?: number;
  /** Radio de la fila interior respecto al exterior (0..1). */
  radioInterior?: number;
}

/**
 * Reparte `total` escaños en `filas` arcos concéntricos con densidad uniforme (cada fila recibe
 * escaños en proporción a su radio) y los devuelve ordenados de izquierda a derecha.
 */
export function posicionesHemiciclo(
  total: number,
  opciones: OpcionesHemiciclo = {},
): PosicionEscano[] {
  if (!Number.isInteger(total) || total <= 0) return [];
  const filas = Math.max(
    1,
    Math.min(opciones.filas ?? (total >= 300 ? 8 : Math.ceil(total / 40)), total),
  );
  const r0 = opciones.radioInterior ?? 0.4;
  const radios = Array.from({ length: filas }, (_, i) =>
    filas === 1 ? 1 : r0 + ((1 - r0) * i) / (filas - 1),
  );
  const sumaRadios = radios.reduce((s, r) => s + r, 0);

  // Escaños por fila proporcionales al radio, con el resto por mayores restos.
  const exactos = radios.map((r) => (total * r) / sumaRadios);
  const porFila = exactos.map(Math.floor);
  let resto = total - porFila.reduce((s, n) => s + n, 0);
  const orden = exactos.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; resto > 0; k = (k + 1) % filas, resto--) porFila[orden[k]![1]]! += 1;

  const posiciones: PosicionEscano[] = [];
  radios.forEach((r, fila) => {
    const n = porFila[fila]!;
    for (let j = 0; j < n; j++) {
      const angulo = n === 1 ? Math.PI / 2 : Math.PI - (Math.PI * j) / (n - 1);
      posiciones.push({ x: r * Math.cos(angulo), y: r * Math.sin(angulo), fila, angulo });
    }
  });
  // Izquierda → derecha; a igual ángulo, de dentro afuera.
  return posiciones.sort((a, b) => b.angulo - a.angulo || a.fila - b.fila);
}

export interface PartidoEnHemiciclo {
  id: string;
  escanos: number;
}

/**
 * Asigna a cada posición el partido que le toca, recorriendo los partidos en el orden recibido
 * (ordénalos antes por `ordenHemiciclo`). Devuelve un id por posición; sobra → null.
 */
export function asignarEscanos(
  posiciones: readonly PosicionEscano[],
  partidos: readonly PartidoEnHemiciclo[],
): (string | null)[] {
  const ids: (string | null)[] = [];
  for (const p of partidos) for (let i = 0; i < p.escanos; i++) ids.push(p.id);
  return posiciones.map((_, i) => ids[i] ?? null);
}
