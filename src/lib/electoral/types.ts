/**
 * Tipos del dominio electoral, compartidos por cliente, servidor y scripts.
 * Ver docs/architecture/data-model.md.
 */

/** Elección: en la API oficial, 2 = Congreso y 3 = Senado. */
export type Eleccion = "congreso" | "senado";

/** Convocatoria en formato MM-AA, como en la API oficial: '11-26' (29N), '07-23', '11-19'… */
export type Convocatoria = string;

/** Nivel territorial. En la API: l = 1 | 20 | 30 | 70 | 90. */
export type Nivel = "nacional" | "comunidad" | "circunscripcion" | "isla" | "municipio";

export interface Partido {
  /** Código de la candidatura en ESA convocatoria; cambia entre convocatorias. */
  codigo: string;
  /** Agrupa marcas territoriales: clave estable para comparar convocatorias y para la porra. */
  agrupacion: string;
  siglas: string;
  nombre: string;
  /** #RRGGBB del catálogo oficial. */
  color: string;
}

export interface Ambito {
  /** scopeId de la API ("c" del nomenclátor). */
  id: string;
  /** Código INE o electoral ("co"). */
  codigo: string;
  nombre: string;
  nivel: Nivel;
  padreId: string | null;
  /** Escaños en juego (solo en circunscripciones). */
  escanos?: number;
}

export interface ResultadoPartido {
  agrupacion: string;
  codigo: string;
  votos: number;
  /** Porcentaje sobre votos válidos. */
  porcentaje: number;
  escanos: number;
}

export interface Resultado {
  eleccion: Eleccion;
  convocatoria: Convocatoria;
  ambitoId: string;
  tipo: "provisional" | "definitivo";
  porcEscrutado: number;
  participacion: number;
  votosValidos: number;
  votosBlancos: number;
  votosNulos: number;
  abstencion: number;
  /** Ordenados por votos; SIN el agregado "partidoResto" de la API. */
  partidos: ResultadoPartido[];
  /** ISO 8601. */
  actualizadoEn: string;
}

/** Escaños por clave (normalmente la agrupación). */
export type Escanos = Record<string, number>;
