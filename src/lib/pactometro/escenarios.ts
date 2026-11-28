import { ordenarIdeologicamente } from "@/lib/partidos/orden";
import type { PartidoPactometro, SeleccionPactometro } from "./types";

export interface EscenarioMockPactometro {
  id: "resultado-2023" | "empate-175" | "ningun-bloque" | "partido-bisagra";
  nombre: string;
  descripcion: string;
  partidos: readonly PartidoPactometro[];
  seleccionInicial: SeleccionPactometro;
}

function ordenar(partidos: readonly PartidoPactometro[]): readonly PartidoPactometro[] {
  return ordenarIdeologicamente(partidos, (p) => p.clave);
}

/**
 * Resultado oficial definitivo del 23J 2023 (350 escaños), mapeado a agrupaciones 11-26
 * con las siglas de 2023 (`SUMAR` en clave `"13"`).
 */
export const PARTIDOS_2023_OFICIAL: readonly PartidoPactometro[] = ordenar([
  { clave: "7", siglas: "PP", color: "#0556a1", escanos: 137 },
  { clave: "1", siglas: "PSOE", color: "#e11318", escanos: 121 },
  { clave: "6", siglas: "VOX", color: "#1EC118", escanos: 33 },
  { clave: "13", siglas: "SUMAR", color: "#FF0B57", escanos: 31 },
  { clave: "43", siglas: "ERC", color: "#FF4D5A", escanos: 7 },
  { clave: "42", siglas: "Junts", color: "#00C5B3", escanos: 7 },
  { clave: "133", siglas: "EH Bildu", color: "#8CB500", escanos: 6 },
  { clave: "70", siglas: "EAJ-PNV", color: "#288a59", escanos: 5 },
  { clave: "109", siglas: "BNG", color: "#76b2e1", escanos: 1 },
  { clave: "28", siglas: "CCa", color: "#E8C900", escanos: 1 },
  { clave: "67", siglas: "UPN", color: "#0C007C", escanos: 1 },
]);

/**
 * Empate exacto 175-175: ningún bloque alcanza 176 ni mayoría simple si todos votan Sí o No;
 * basta una abstención para desbloquear en segunda votación.
 */
export const PARTIDOS_EMPATE_175: readonly PartidoPactometro[] = ordenar([
  { clave: "7", siglas: "PP", color: "#0556a1", escanos: 138 },
  { clave: "6", siglas: "VOX", color: "#1EC118", escanos: 35 },
  { clave: "67", siglas: "UPN-PP", color: "#0556a1", escanos: 2 },
  { clave: "1", siglas: "PSOE", color: "#e11318", escanos: 122 },
  { clave: "13", siglas: "FA", color: "#B8D856", escanos: 24 },
  { clave: "12", siglas: "PODEMOS", color: "#8A64E9", escanos: 4 },
  { clave: "43", siglas: "ERC", color: "#FF4D5A", escanos: 8 },
  { clave: "42", siglas: "JxCat", color: "#00C5B3", escanos: 6 },
  { clave: "133", siglas: "EH BILDU", color: "#8CB500", escanos: 6 },
  { clave: "70", siglas: "EAJ-PNV", color: "#288a59", escanos: 5 },
]);

/**
 * Parlamento muy fragmentado donde ningún bloque ideológico natural alcanza 176
 * (PP+VOX=158, bloque progresista=162, resto de 30 escaños repartidos).
 */
export const PARTIDOS_NINGUN_BLOQUE: readonly PartidoPactometro[] = ordenar([
  { clave: "7", siglas: "PP", color: "#0556a1", escanos: 124 },
  { clave: "1", siglas: "PSOE", color: "#e11318", escanos: 112 },
  { clave: "6", siglas: "VOX", color: "#1EC118", escanos: 34 },
  { clave: "13", siglas: "FA", color: "#B8D856", escanos: 24 },
  { clave: "12", siglas: "PODEMOS", color: "#8A64E9", escanos: 8 },
  { clave: "43", siglas: "ERC", color: "#FF4D5A", escanos: 10 },
  { clave: "42", siglas: "JxCat", color: "#00C5B3", escanos: 10 },
  { clave: "133", siglas: "EH BILDU", color: "#8CB500", escanos: 8 },
  { clave: "70", siglas: "EAJ-PNV", color: "#288a59", escanos: 7 },
  { clave: "3", siglas: "SALF", color: "#9D4F2A", escanos: 6 },
  { clave: "109", siglas: "BNG", color: "#76b2e1", escanos: 3 },
  { clave: "28", siglas: "CCa-1ºCAN", color: "#E8C900", escanos: 2 },
  { clave: "21", siglas: "TERUEL EXISTE", color: "#01653F", escanos: 2 },
]);

/**
 * Partido bisagra (`JxCat`, 8 escaños):
 * - Bloque A sin bisagra = 172, Bloque B = 170.
 * - Si el bisagra vota No → 172 vs 178 (`no-sale`).
 * - Si el bisagra se abstiene → 172 vs 170 (`segunda`).
 * - Si el bisagra vota Sí → 180 vs 170 (`primera`).
 */
export const PARTIDOS_BISAGRA: readonly PartidoPactometro[] = ordenar([
  { clave: "1", siglas: "PSOE", color: "#e11318", escanos: 122 },
  { clave: "13", siglas: "FA", color: "#B8D856", escanos: 26 },
  { clave: "12", siglas: "PODEMOS", color: "#8A64E9", escanos: 5 },
  { clave: "43", siglas: "ERC", color: "#FF4D5A", escanos: 7 },
  { clave: "133", siglas: "EH BILDU", color: "#8CB500", escanos: 6 },
  { clave: "70", siglas: "EAJ-PNV", color: "#288a59", escanos: 5 },
  { clave: "109", siglas: "BNG", color: "#76b2e1", escanos: 1 },
  { clave: "42", siglas: "JxCat", color: "#00C5B3", escanos: 8 },
  { clave: "7", siglas: "PP", color: "#0556a1", escanos: 136 },
  { clave: "6", siglas: "VOX", color: "#1EC118", escanos: 32 },
  { clave: "28", siglas: "CCa-1ºCAN", color: "#E8C900", escanos: 1 },
  { clave: "67", siglas: "UPN-PP", color: "#0556a1", escanos: 1 },
]);

export const ESCENARIOS_PACTOMETRO: Readonly<
  Record<EscenarioMockPactometro["id"], EscenarioMockPactometro>
> = {
  "resultado-2023": {
    id: "resultado-2023",
    nombre: "Resultado final de 2023",
    descripcion: "Reparto oficial del 23J (350 escaños). Investidura de 2023: 179 síes.",
    partidos: PARTIDOS_2023_OFICIAL,
    seleccionInicial: {
      "1": "si",
      "13": "si",
      "43": "si",
      "42": "si",
      "133": "si",
      "70": "si",
      "109": "si",
      "28": "si",
      "7": "no",
      "6": "no",
      "67": "no",
    },
  },
  "empate-175": {
    id: "empate-175",
    nombre: "Empate 175–175",
    descripcion: "Dos bloques exactos de 175 escaños: bloqueo total sin abstenciones.",
    partidos: PARTIDOS_EMPATE_175,
    seleccionInicial: {
      "7": "si",
      "6": "si",
      "67": "si",
      "1": "no",
      "13": "no",
      "12": "no",
      "43": "no",
      "42": "no",
      "133": "no",
      "70": "no",
    },
  },
  "ningun-bloque": {
    id: "ningun-bloque",
    nombre: "Ningún bloque llega",
    descripcion: "Congreso fragmentado donde ningún bloque tradicional alcanza los 176 escaños.",
    partidos: PARTIDOS_NINGUN_BLOQUE,
    seleccionInicial: {
      "7": "si",
      "6": "si",
      "1": "no",
      "13": "no",
      "12": "no",
      "43": "no",
      "133": "no",
      "109": "no",
    },
  },
  "partido-bisagra": {
    id: "partido-bisagra",
    nombre: "Partido bisagra",
    descripcion:
      "Un partido de 8 escaños (JxCat) decide entre bloqueo, 2.ª votación o mayoría absoluta.",
    partidos: PARTIDOS_BISAGRA,
    seleccionInicial: {
      "1": "si",
      "13": "si",
      "12": "si",
      "43": "si",
      "133": "si",
      "70": "si",
      "109": "si",
      "42": "abstencion",
      "7": "no",
      "6": "no",
      "28": "no",
      "67": "no",
    },
  },
};
