import type { Eleccion, Escanos, Partido, Resultado } from "@/lib/electoral";
import type {
  CabeceraDashboard,
  DetalleProvinciaDashboard,
  ProvinciaDashboard,
} from "@/lib/dashboard/types";

export const ESPANA_SCOPE_ID = "00000000000000000000000b";

export const ELECCION_A_CODIGO: Record<Eleccion, 2 | 3> = {
  congreso: 2,
  senado: 3,
};

export type ModoFuente = "directo" | "simulacion";
export type OrigenDatos = "vercel" | "pc" | "rtve" | "simulacion";

export type MetaPartido = Pick<Partido, "siglas" | "nombre" | "color">;

export interface CatalogoPartidos {
  readonly porCodigo: Record<string, Partido>;
  readonly porAgrupacion: Record<string, MetaPartido>;
}

/**
 * Una circunscripción del resumen: lo que necesita la portada (ProvinciaDashboard, DS-01) más
 * el más votado y los porcentajes por agrupación.
 */
export interface ResumenCircunscripcion extends ProvinciaDashboard {
  /** Agrupación más votada, o null si aún no hay votos escrutados. */
  ganador: string | null;
  /** Escaños por agrupación (omite partidos con 0 escaños). */
  escanos: Escanos;
  /** % sobre votos válidos por agrupación (solo las que tienen votos). */
  porcentajes: Record<string, number>;
}

/** Respuesta normalizada de GET /api/live/resumen (ver docs/architecture/data-model.md). */
export interface ResumenEnDirecto {
  nacional: Resultado;
  anterior: Resultado | null;
  circunscripciones: ResumenCircunscripcion[];
  /** Cabecera de la portada (DS-01): % escrutado, circunscripciones con datos, participación y escaños. */
  cabecera: CabeceraDashboard;
  partidos: Record<string, MetaPartido>;
  /** true si se sirve el último dato bueno por fallo de la fuente oficial. */
  stale: boolean;
  modo: ModoFuente;
  error?: string;
}

export interface DetalleMunicipio {
  ambitoId: string;
  codigo: string;
  nombre: string;
  porcEscrutado: number;
  participacion: number;
  votosValidos: number;
  ganador: string | null;
  partidos: Array<{
    agrupacion: string;
    votos: number;
    porcentaje: number;
  }>;
}

/** Respuesta normalizada de GET /api/live/ambito/[scopeId]. */
export interface DetalleAmbito {
  ambito: {
    id: string;
    codigo: string;
    nombre: string;
  };
  actual: Resultado;
  anterior: Resultado | null;
  /** Vista de provincia lista para el modal/hoja inferior de DS-06. */
  detalleProvincia?: DetalleProvinciaDashboard;
  municipios: DetalleMunicipio[];
  partidos: Record<string, MetaPartido>;
  stale: boolean;
  modo: ModoFuente;
  error?: string;
}

/** Respuesta normalizada de GET /api/live/estado (ver ADR 0004). */
export interface EstadoEnDirecto {
  abierto: boolean;
  fase: number;
  version: number;
  pollMs: number;
  actualizadoEn: string;
  modo: ModoFuente;
  porcEscrutado?: number;
  stale: boolean;
  error?: string;
}

export interface LiveMeta {
  actualizadoEn: string;
  origen: OrigenDatos;
  error: string | null;
}
