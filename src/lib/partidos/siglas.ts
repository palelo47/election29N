/**
 * Siglas que se muestran en la app cuando las del catálogo oficial no sirven para una etiqueta
 * corta («COMPROMIS-EUPV-PODEM-ERPV», «JxCAT - JUNTS», «B.N.G.», «EH BILDU»). Es el único sitio
 * donde se cambian: el normalizador las aplica a toda la app (portada, mapa, provincia,
 * pactómetro y porras). Las claves son agrupaciones de cada convocatoria del catálogo oficial.
 */
export const SIGLAS_VISIBLES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  // 29N 2026 (11-26)
  "11-26": {
    "133": "EH Bildu",
    "42": "Junts",
    "28": "CCa",
    "30": "UPC",
    "77": "Compromís",
    "21": "Teruel Existe",
    "74": "UPN",
  },
  // 23J 2023 (07-23): simulación y comparativa con 2023
  "07-23": {
    "57": "Junts",
    "65": "BNG",
    "74": "UPN",
  },
};

/** Sigla para mostrar: la corregida si la hay; si no, la oficial. */
export function siglasVisibles(
  convocatoria: string,
  agrupacion: string,
  siglasOficiales: string,
): string {
  return SIGLAS_VISIBLES[convocatoria]?.[agrupacion] ?? siglasOficiales;
}
