/**
 * Colores de partido: el ÚNICO sitio donde se decide con qué color se pinta un partido.
 *
 * - Base: el color oficial del catálogo de Interior (getPartidosColorAgrup), por agrupación.
 * - AJUSTES_COLOR: sustituciones manuales por agrupación, si un color oficial no funciona.
 * - colorPartido(): garantiza un contraste mínimo de 3:1 con la superficie del tema
 *   (WCAG 1.4.11, elementos gráficos), oscureciendo o aclarando lo mínimo necesario.
 *
 * Los colores de partido identifican; nunca se usan para texto. Junto a cada color va
 * siempre su sigla (leyenda o etiqueta directa), porque varios colores oficiales se
 * confunden entre sí con daltonismo.
 */

export type Tema = "claro" | "oscuro";

/** Superficies de los gráficos en cada tema (las mismas que --surface en globals.css). */
export const SUPERFICIES: Record<Tema, string> = {
  claro: "#ffffff",
  oscuro: "#191919",
};

/** Color para "Otros" y para partidos sin color en el catálogo. */
export const COLOR_OTROS = "#8c8c8c";

/** Contraste mínimo de un elemento gráfico con su fondo. */
export const CONTRASTE_GRAFICO = 3;

/**
 * Sustituciones manuales por agrupación (clave: `agrupacion` del catálogo 11-26).
 * Vacío a propósito: se usan los colores oficiales salvo que haya un motivo.
 */
export const AJUSTES_COLOR: Readonly<Record<string, string>> = {};

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

function aRgb(hex: string): [number, number, number] {
  const m = HEX.exec(hex.trim());
  if (!m) throw new Error(`Color no válido: ${hex}`);
  let h = m[1]!;
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function aHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

/** Normaliza a #rrggbb en minúsculas. */
export function normalizarHex(hex: string): string {
  return aHex(aRgb(hex));
}

function luminancia(hex: string): number {
  const [r, g, b] = aRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Ratio de contraste WCAG entre dos colores (1 a 21). */
export function contraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Color de texto legible encima de un relleno de color (para etiquetas dentro de barras). */
export function colorTextoSobre(fondo: string): "#ffffff" | "#0b0b0b" {
  return contraste(fondo, "#ffffff") >= contraste(fondo, "#0b0b0b") ? "#ffffff" : "#0b0b0b";
}

function mezclar(hex: string, hacia: string, t: number): string {
  const a = aRgb(hex);
  const b = aRgb(hacia);
  return aHex([0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as [number, number, number]);
}

/**
 * Devuelve `hex` o la versión más cercana (mezclando hacia negro en fondos claros y hacia
 * blanco en oscuros) que alcance `minimo` de contraste con `superficie`.
 */
export function colorGrafico(hex: string, superficie: string, minimo = CONTRASTE_GRAFICO): string {
  const base = normalizarHex(hex);
  if (contraste(base, superficie) >= minimo) return base;
  const hacia = luminancia(superficie) > 0.5 ? "#000000" : "#ffffff";
  for (let t = 0.05; t <= 1; t += 0.05) {
    const c = mezclar(base, hacia, t);
    if (contraste(c, superficie) >= minimo) return c;
  }
  return hacia;
}

/** Color con el que se pinta una agrupación en un tema. */
export function colorPartido(
  agrupacion: string,
  colorOficial: string | null | undefined,
  tema: Tema,
): string {
  const elegido = AJUSTES_COLOR[agrupacion] ?? colorOficial ?? COLOR_OTROS;
  return colorGrafico(HEX.test(elegido) ? elegido : COLOR_OTROS, SUPERFICIES[tema]);
}
