/**
 * Orden ideológico (izquierda → derecha) de las agrupaciones del 29N 2026 (catálogo 11-26).
 * ÚNICO sitio de configuración: lo usan el hemiciclo de la portada (DS-01/DS-04) y el pactómetro (PM).
 *
 * Es una convención editorial, no un dato oficial: sigue la colocación habitual en los medios
 * (izquierda estatal, soberanistas de izquierda, PSOE, nacionalistas y regionalistas de centro,
 * PP, derecha). Cambiarla aquí la cambia en toda la app.
 */
export const ORDEN_IDEOLOGICO_29N: readonly { agrupacion: string; siglas: string }[] = [
  { agrupacion: "12", siglas: "PODEMOS" },
  { agrupacion: "13", siglas: "FA" },
  { agrupacion: "77", siglas: "COMPROMÍS" },
  { agrupacion: "30", siglas: "UPC (NC-BC, Podemos, IU, Sumar)" },
  { agrupacion: "133", siglas: "EH BILDU" },
  { agrupacion: "43", siglas: "ERC" },
  { agrupacion: "109", siglas: "BNG" },
  { agrupacion: "1", siglas: "PSOE" },
  { agrupacion: "21", siglas: "TERUEL EXISTE" },
  { agrupacion: "70", siglas: "EAJ-PNV" },
  { agrupacion: "28", siglas: "CCa" },
  { agrupacion: "42", siglas: "JxCat" },
  { agrupacion: "67", siglas: "UPN-PP" },
  { agrupacion: "7", siglas: "PP" },
  { agrupacion: "6", siglas: "VOX" },
  { agrupacion: "3", siglas: "SALF" },
];

const POSICION = new Map(ORDEN_IDEOLOGICO_29N.map((p, i) => [p.agrupacion, i]));
/** Las agrupaciones que no están en la lista van en el centro, justo antes de CCa. */
const POSICION_DESCONOCIDA = (POSICION.get("28") ?? ORDEN_IDEOLOGICO_29N.length) - 0.5;

/** Posición en el eje (menor = más a la izquierda). */
export function posicionIdeologica(agrupacion: string): number {
  return POSICION.get(agrupacion) ?? POSICION_DESCONOCIDA;
}

/** Ordena de izquierda a derecha; a igual posición, por la clave (estable). */
export function ordenarIdeologicamente<T>(
  items: readonly T[],
  agrupacionDe: (item: T) => string,
): T[] {
  return [...items].sort((a, b) => {
    const pa = posicionIdeologica(agrupacionDe(a));
    const pb = posicionIdeologica(agrupacionDe(b));
    return pa - pb || agrupacionDe(a).localeCompare(agrupacionDe(b));
  });
}
