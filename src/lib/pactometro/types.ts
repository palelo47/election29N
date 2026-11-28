/**
 * Contrato de estado del pactómetro (/pactometro), cerrado en PM-01.
 * La lógica (sumas, umbrales, URL, recálculo) es PM-02; la página, PM-03.
 * Diseño: docs/architecture/design-system.md («Pactómetro»).
 *
 * Las claves de partido son SIEMPRE agrupaciones del catálogo 11-26 (29N 2026), también al
 * mostrar el resultado de 2023: sus candidaturas se traducen con EQUIVALENCIA_2023 (y se
 * muestran con su sigla de entonces).
 */

/** Lo que hace un partido en la votación de investidura. Sin entrada = aún sin decidir. */
export type VotoPactometro = "si" | "no" | "abstencion";

/** agrupación 11-26 → voto. */
export type SeleccionPactometro = Readonly<Record<string, VotoPactometro>>;

/** De dónde salen los escaños que se reparten. */
export type OrigenEscanos =
  /** Escrutinio de la noche: provisional, con su % escrutado a la vista. */
  | "directo"
  /** Resultado definitivo de las generales de 2023. */
  | "resultado-2023";

export interface PartidoPactometro {
  /** Agrupación 11-26 (clave de la selección). */
  clave: string;
  /** Sigla que se muestra (la de 2023 si el origen es 2023: «SUMAR»). */
  siglas: string;
  /** Color oficial; se pinta con colorPartido(). */
  color: string | null;
  escanos: number;
}

export interface EstadoPactometro {
  origen: OrigenEscanos;
  seleccion: SeleccionPactometro;
  /** Modo para proyectar: medidor y resultado a pantalla completa, sin controles. */
  pantallaGrande: boolean;
}

/** Lo que pinta el resultado (lo calcula PM-02). */
export interface ResultadoPactometro {
  si: number;
  no: number;
  abstencion: number;
  sinDecidir: number;
  /** 176 − sí (0 si ya llega). */
  faltanParaMayoria: number;
  /**
   * "primera": sí ≥ 176 (mayoría absoluta).
   * "segunda": no llega a 176 pero sí > no (mayoría simple en segunda votación).
   * "no-sale": sí ≤ no.
   */
  desenlace: "primera" | "segunda" | "no-sale";
}

// ----------------------------------------------------------------------------- URL compartible

/**
 * /pactometro?si=PSOE,FA&no=PP,VOX&abs=JUNTS&origen=2023&pantalla=1
 * - Valores: siglas en mayúsculas, separadas por comas (las de SIGLAS_URL). Se ignoran las desconocidas.
 * - `origen`: "directo" (por defecto) o "2023". `pantalla=1` abre el modo pantalla grande.
 * - Sin parámetros: nada decidido.
 */
export const PARAMETROS_URL = {
  si: "si",
  no: "no",
  abstencion: "abs",
  origen: "origen",
  pantallaGrande: "pantalla",
} as const;

/** Sigla de URL (estable, sin espacios ni acentos) por agrupación 11-26. */
export const SIGLAS_URL: Readonly<Record<string, string>> = {
  "1": "PSOE",
  "7": "PP",
  "6": "VOX",
  "13": "FA",
  "12": "PODEMOS",
  "43": "ERC",
  "42": "JUNTS",
  "133": "BILDU",
  "70": "PNV",
  "109": "BNG",
  "28": "CC",
  "67": "UPN",
  "77": "COMPROMIS",
  "30": "UPC",
  "21": "TERUEL",
  "3": "SALF",
};

// ----------------------------------------------------------------------------- 2023 → 2026

/**
 * Candidaturas de 2023 (agrupación 07-23) → agrupación 11-26, para usar las mismas claves y pactos
 * con el resultado de 2023. SUMAR 2023 se asimila a FA (Frente Amplio), su sucesor principal.
 */
export const EQUIVALENCIA_2023: Readonly<Record<string, string>> = {
  "5": "7", // PP
  "2": "1", // PSOE
  "6": "6", // VOX
  "10": "13", // SUMAR → FA
  "50": "43", // ERC
  "57": "42", // JUNTS
  "71": "133", // EH BILDU
  "75": "70", // EAJ-PNV
  "65": "109", // BNG
  "31": "28", // CCa
  "74": "67", // UPN
};

// ----------------------------------------------------------------------------- pactos rápidos

export interface PactoPredefinido {
  id: string;
  nombre: string;
  /** Agrupaciones 11-26 que votan sí; el resto queda sin decidir (salvo `no`). */
  si: readonly string[];
  no?: readonly string[];
  descripcion: string;
}

/**
 * PROPUESTA (la valida el humano en PM-02): neutros, sin nombres de líderes ni valoraciones.
 */
export const PACTOS_PREDEFINIDOS: readonly PactoPredefinido[] = [
  {
    id: "investidura-2023",
    nombre: "Bloque de la investidura de 2023",
    si: ["1", "13", "12", "43", "42", "133", "70", "109", "28"],
    descripcion: "Los partidos que votaron sí en la investidura de noviembre de 2023.",
  },
  {
    id: "pp-vox",
    nombre: "PP + VOX",
    si: ["7", "6"],
    descripcion: "Suma de PP y VOX.",
  },
  {
    id: "pp-vox-upn-cc",
    nombre: "PP + VOX + UPN + CC",
    si: ["7", "6", "67", "28"],
    descripcion: "Los partidos que votaron sí en la investidura fallida de septiembre de 2023.",
  },
  {
    id: "gran-coalicion",
    nombre: "PSOE + PP",
    si: ["1", "7"],
    descripcion: "Suma de los dos partidos con más escaños.",
  },
];
