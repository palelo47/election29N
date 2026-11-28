/**
 * Contrato compartido del módulo de Porras (PR-01): tipos de porra y sus opciones, porra,
 * participación, vistas públicas y de admin, límites y claves de Redis.
 *
 * Lo usan el backend público (PR-04), el admin (PR-02/PR-03) y el formulario (PR-05).
 * Ver docs/architecture/data-model.md («Porras») y docs/adr/0005-almacenamiento.md.
 */

import type { ResultadoRealPorra } from "./resultado-real";
import type { Clasificacion } from "./scoring";

// ----------------------------------------------------------------------------- tipos de porra

export type TipoPorra = "espana" | "catalunya";

export interface OpcionPorra {
  /** Clave estable de la opción en `Participacion.escanos` (minúsculas, sin espacios). */
  id: string;
  /** Lo que ve la gente junto al color. */
  siglas: string;
  nombre: string;
  /**
   * Agrupaciones del catálogo oficial de Interior (convocatoria 11-26) que suman en esta opción
   * al comparar con el resultado real, o "resto" para todo lo que no esté en otra opción.
   */
  agrupaciones: readonly string[] | "resto";
  /** Color oficial del catálogo (se pinta con colorPartido); null = gris de «Otros». */
  colorOficial: string | null;
}

export interface DefinicionTipoPorra {
  tipo: TipoPorra;
  nombre: string;
  /** Qué se reparte, para usar tras «los N escaños del…»: «Congreso de los Diputados». */
  ambito: string;
  /** Las opciones de una participación deben sumar exactamente esto. */
  escanosTotales: number;
  /** En el orden en que se muestran (fijo, no por resultado). */
  opciones: readonly OpcionPorra[];
}

/**
 * España: los 350 escaños del Congreso en cinco bloques.
 * «Regionalistas» recoge todo lo demás (nacionalistas, regionalistas y cualquier otra fuerza).
 */
const ESPANA: DefinicionTipoPorra = {
  tipo: "espana",
  nombre: "España",
  ambito: "Congreso de los Diputados",
  escanosTotales: 350,
  opciones: [
    {
      id: "pp",
      siglas: "PP",
      nombre: "Partido Popular",
      agrupaciones: ["7", "67"],
      colorOficial: "#0556a1",
    },
    {
      id: "psoe",
      siglas: "PSOE",
      nombre: "PSOE (y PSC)",
      agrupaciones: ["1"],
      colorOficial: "#e11318",
    },
    { id: "vox", siglas: "VOX", nombre: "VOX", agrupaciones: ["6"], colorOficial: "#1EC118" },
    {
      id: "fa",
      siglas: "FA",
      nombre: "Frente Amplio",
      agrupaciones: ["13"],
      colorOficial: "#B8D856",
    },
    {
      id: "regionalistas",
      siglas: "Regionalistas",
      nombre: "Regionalistas, nacionalistas y otros",
      agrupaciones: "resto",
      colorOficial: null,
    },
  ],
};

/**
 * Catalunya: los 48 escaños de Barcelona (32), Girona (6), Lleida (4) y Tarragona (6).
 * Las fuerzas con más del 1,5 % en las encuestas de noviembre de 2026 (YouGov/ARA 13/11:
 * PSC 29,6 · ERC 19,0 · PP 13,1 · VOX 12,2 · Junts 10,3 · Comuns-FA 6,0) que concurren el 29N.
 * Aliança Catalana, la CUP y Podemos no presentan candidatura al Congreso en Cataluña.
 */
const CATALUNYA: DefinicionTipoPorra = {
  tipo: "catalunya",
  nombre: "Catalunya",
  ambito: "Congreso por Cataluña",
  escanosTotales: 48,
  opciones: [
    {
      id: "psc",
      siglas: "PSC",
      nombre: "Partit dels Socialistes de Catalunya",
      agrupaciones: ["1"],
      colorOficial: "#e11318",
    },
    {
      id: "erc",
      siglas: "ERC",
      nombre: "Esquerra Republicana de Catalunya",
      agrupaciones: ["43"],
      colorOficial: "#FF4D5A",
    },
    {
      id: "junts",
      siglas: "Junts",
      nombre: "Junts per Catalunya",
      agrupaciones: ["42"],
      colorOficial: "#00C5B3",
    },
    {
      id: "pp",
      siglas: "PP",
      nombre: "Partit Popular",
      agrupaciones: ["7"],
      colorOficial: "#0556a1",
    },
    { id: "vox", siglas: "VOX", nombre: "VOX", agrupaciones: ["6"], colorOficial: "#1EC118" },
    {
      id: "comuns",
      siglas: "Comuns-FA",
      nombre: "Comuns-Front Ampli",
      agrupaciones: ["13"],
      colorOficial: "#B8D856",
    },
    {
      id: "otros",
      siglas: "Otros",
      nombre: "Otras candidaturas",
      agrupaciones: "resto",
      colorOficial: null,
    },
  ],
};

export const TIPOS_PORRA: Readonly<Record<TipoPorra, DefinicionTipoPorra>> = {
  espana: ESPANA,
  catalunya: CATALUNYA,
};

// ----------------------------------------------------------------------------- límites

export const LIMITES_PORRA = {
  nombrePorraMax: 80,
  nombreParticipanteMin: 2,
  nombreParticipanteMax: 40,
  notaMax: 280,
  participacionesMaxPorPorra: 500,
  preguntasExtraMax: 5,
  respuestaCortaMax: 120,
} as const;

/** Cierre por defecto: 29/11/2026 a las 20:00 en Madrid (cierre de colegios en la península). */
export const CIERRE_POR_DEFECTO = "2026-11-29T19:00:00.000Z";

// ----------------------------------------------------------------------------- preguntas extra

/**
 * Preguntas opcionales además de los escaños (preparado para el futuro; hoy ninguna porra las usa).
 * «binaria»: sí/no. «corta»: texto de hasta LIMITES_PORRA.respuestaCortaMax caracteres.
 */
export interface PreguntaExtra {
  id: string;
  tipo: "binaria" | "corta";
  enunciado: string;
  obligatoria: boolean;
}

export type RespuestaExtra = boolean | string;

// ----------------------------------------------------------------------------- porra y participación

/** Porra tal como se guarda (solo la ve el admin). */
export interface Porra {
  /** UUID v4; es lo que va en /porras/<id>. */
  id: string;
  nombre: string;
  tipo: TipoPorra;
  /** ISO 8601. A partir de aquí el servidor no acepta participaciones. */
  cierre: string;
  /** El admin puede cerrarla antes de `cierre`. */
  cerradaManualmente: boolean;
  preguntas: PreguntaExtra[];
  creadaEn: string;
  actualizadaEn: string;
}

/** Una participación. No se edita: una vez enviada, queda así. */
export interface Participacion {
  /** UUID v4. */
  id: string;
  porraId: string;
  /** Nombre visible del participante (2–40 caracteres). Se puede repetir entre participaciones. */
  nombre: string;
  /** Mensaje libre (0–280 caracteres). */
  nota: string;
  /** Escaños por `OpcionPorra.id`; enteros ≥ 0 que suman `escanosTotales` del tipo. */
  escanos: Record<string, number>;
  /** Respuestas por `PreguntaExtra.id`. */
  respuestas: Record<string, RespuestaExtra>;
  creadaEn: string;
}

// ----------------------------------------------------------------------------- vistas por API

/**
 * GET /api/porras/[id] — lo único que ve el público (PR-04).
 * Nunca incluye participantes, su número, otras participaciones ni otras porras.
 */
export interface PorraPublica {
  id: string;
  nombre: string;
  tipo: TipoPorra;
  ambito: string;
  escanosTotales: number;
  opciones: readonly Pick<OpcionPorra, "id" | "siglas" | "nombre" | "colorOficial">[];
  preguntas: PreguntaExtra[];
  cierre: string;
  aceptaParticipaciones: boolean;
}

/** POST /api/porras/[id] — cuerpo que envía el formulario (PR-05). */
export interface NuevaParticipacion {
  nombre: string;
  nota: string;
  escanos: Record<string, number>;
  respuestas?: Record<string, RespuestaExtra>;
}

/** Errores de POST /api/porras/[id], para que el formulario muestre el mensaje adecuado. */
export type ErrorParticipacion =
  | "no_encontrada" // 404 genérico: UUID inválido o porra inexistente
  | "cerrada" // 409: pasado el cierre o cerrada por el admin
  | "llena" // 409: alcanzado participacionesMaxPorPorra
  | "invalida" // 400: validación (detalle por campo en `campos`)
  | "demasiadas_peticiones"; // 429: rate limit

export interface RespuestaErrorParticipacion {
  error: ErrorParticipacion;
  /** Solo con "invalida": mensaje por campo ("nombre", "nota", "escanos", "respuestas.<id>"). */
  campos?: Record<string, string>;
}

/** Fila del listado de /porras/admin (PR-03). */
export interface PorraResumenAdmin {
  id: string;
  nombre: string;
  tipo: TipoPorra;
  cierre: string;
  abierta: boolean;
  /** true si el admin la finalizó (PR-12): resultado y clasificación congelados. */
  finalizada: boolean;
  participantes: number;
  creadaEn: string;
}

/** Alta y edición desde el admin (PR-03). `tipo` no se puede cambiar si ya hay participaciones. */
export interface DatosPorraAdmin {
  nombre: string;
  tipo: TipoPorra;
  cierre?: string;
  cerradaManualmente?: boolean;
  preguntas?: PreguntaExtra[];
}

// ----------------------------------------------------------------------------- puntuación

/**
 * La puntuación está en `./scoring.ts` (PR-07/PR-09): `calcularClasificacion()` es una función
 * pura sobre las participaciones y el resultado real por opción (`resultadoPorOpcion()`).
 * La clasificación se calcula al vuelo; solo se guarda al finalizar la porra.
 */

/**
 * Foto final de una porra (PR-12): se guarda al finalizarla y no cambia después.
 * GET de la clasificación la devuelve en vez de la del directo.
 */
export interface FinalPorra {
  porraId: string;
  /** ISO 8601 del momento en que el admin la finalizó. */
  finalizadaEn: string;
  resultado: ResultadoRealPorra;
  clasificacion: Clasificacion;
}

/** GET /api/porras/admin/porras/[id]/clasificacion (PR-11). */
export interface ClasificacionPorraAdmin {
  porra: { id: string; nombre: string; tipo: TipoPorra; abierta: boolean };
  participantes: number;
  /** "final": foto congelada al finalizar; "directo": calculada ahora con el escrutinio. */
  fuente: "directo" | "final";
  finalizadaEn: string | null;
  resultado: ResultadoRealPorra;
  /** null mientras no hay datos de escrutinio («Aún sin datos»). */
  clasificacion: Clasificacion | null;
  /**
   * Por qué no hay clasificación, cuando se sabe (PR-17). "sin_escrutinio_oficial": la fuente
   * oficial aún no publica datos porque el escrutinio no ha empezado; no es un error.
   */
  motivoSinDatos: "sin_escrutinio_oficial" | null;
}

// ----------------------------------------------------------------------------- claves en Redis

/** Esquema de claves en Upstash Redis (una base por entorno; ver ADR 0005). */
export const CLAVES_PORRAS = {
  /** ZSET de ids de porra, puntuación = creadaEn en ms (listado del admin). */
  indice: "porras:index",
  /** STRING JSON con la `Porra`. */
  porra: (id: string) => `porras:porra:${id}`,
  /** HASH participacionId → JSON de `Participacion`. HLEN = número de participantes. */
  participaciones: (id: string) => `porras:porra:${id}:participaciones`,
  /** STRING JSON con la `FinalPorra` (PR-12). Existe solo si la porra está finalizada. */
  final: (id: string) => `porras:porra:${id}:final`,
  /** STRING JSON con el hash con sal del código de admin (PR-02). */
  codigoAdmin: "porras:admin:code",
  /** Contador con TTL para el rate limit (hashIp = hash de la IP, nunca la IP en claro). */
  rateLimit: (hashIp: string, accion: string) => `rl:${hashIp}:${accion}`,
} as const;

// ----------------------------------------------------------------------------- utilidades

export function definicionDe(tipo: TipoPorra): DefinicionTipoPorra {
  return TIPOS_PORRA[tipo];
}

/** Escaños vacíos (todo a 0) para empezar un formulario. */
export function escanosIniciales(tipo: TipoPorra): Record<string, number> {
  return Object.fromEntries(TIPOS_PORRA[tipo].opciones.map((o) => [o.id, 0]));
}

/** Suma de los escaños de una participación (ignora claves que no sean opciones del tipo). */
export function sumaEscanosPorra(tipo: TipoPorra, escanos: Record<string, number>): number {
  return TIPOS_PORRA[tipo].opciones.reduce((s, o) => s + (escanos[o.id] ?? 0), 0);
}

/** ¿Acepta participaciones ahora? El servidor decide con su reloj, nunca con el del navegador. */
export function porraAbierta(
  porra: Pick<Porra, "cierre" | "cerradaManualmente">,
  ahora: Date,
): boolean {
  return !porra.cerradaManualmente && ahora.getTime() < Date.parse(porra.cierre);
}

/** Vista pública de una porra (lo único que puede salir de GET /api/porras/[id]). */
export function aPorraPublica(porra: Porra, ahora: Date): PorraPublica {
  const def = TIPOS_PORRA[porra.tipo];
  return {
    id: porra.id,
    nombre: porra.nombre,
    tipo: porra.tipo,
    ambito: def.ambito,
    escanosTotales: def.escanosTotales,
    opciones: def.opciones.map(({ id, siglas, nombre, colorOficial }) => ({
      id,
      siglas,
      nombre,
      colorOficial,
    })),
    preguntas: porra.preguntas,
    cierre: porra.cierre,
    aceptaParticipaciones: porraAbierta(porra, ahora),
  };
}

/**
 * Resultado real por opción a partir de escaños por agrupación (p. ej. de /api/live/resumen,
 * sumando solo las circunscripciones del ámbito en Catalunya).
 */
export function resultadoPorOpcion(
  tipo: TipoPorra,
  escanosPorAgrupacion: Record<string, number>,
): Record<string, number> {
  const def = TIPOS_PORRA[tipo];
  const asignadas = new Set(
    def.opciones.flatMap((o) => (o.agrupaciones === "resto" ? [] : o.agrupaciones)),
  );
  const resultado: Record<string, number> = {};
  for (const o of def.opciones) {
    resultado[o.id] =
      o.agrupaciones === "resto"
        ? Object.entries(escanosPorAgrupacion)
            .filter(([a]) => !asignadas.has(a))
            .reduce((s, [, n]) => s + n, 0)
        : o.agrupaciones.reduce((s, a) => s + (escanosPorAgrupacion[a] ?? 0), 0);
  }
  return resultado;
}
