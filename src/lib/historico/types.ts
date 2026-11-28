/**
 * Contrato de vista del módulo de históricos (/historico), cerrado en HI-01.
 *
 * Lo produce el pipeline de HI-03 (data/static/historico/*.json) y lo consumen la página y
 * sus piezas (HI-04 selector y estadísticas, HI-05 hemiciclo, HI-06 evolución).
 * Base: investigación HI-02 (docs/architecture/historico-data-sources.md).
 * Diseño: docs/architecture/design-system.md («Históricos»).
 */

/** Convocatoria en formato MM-AA, como la API oficial: "07-23", "11-19", "04-19", "06-16", "12-15", "11-11". */
export type IdConvocatoria = string;

// ----------------------------------------------------------------------------- índice (selector)

/** data/static/historico/index.json → `convocatorias`, de la más reciente a la más antigua. */
export interface ConvocatoriaIndice {
  id: IdConvocatoria;
  /** ISO, día de la votación: "2023-07-23". */
  fecha: string;
  /** Etiqueta corta para el selector: "23J". */
  etiquetaCorta: string;
  /** Año para el selector: "2023". */
  anio: string;
  /** Título completo: "Generales 23J 2023". */
  titulo: string;
  /** Fichero de detalle relativo a data/static/historico/. */
  fichero: string;
  /** Qué tipo de serie de evolución trae (para avisar antes de cargarla). */
  origenEvolucion: OrigenEvolucion;
}

/** data/static/historico/index.json */
export interface IndiceHistorico {
  convocatorias: ConvocatoriaIndice[];
}

// ----------------------------------------------------------------------------- linajes (rebrandings y alianzas)

/**
 * Relación de una candidatura histórica con las agrupaciones del 29N 2026 (catálogo 11-26).
 * Ver HI-02 §3.
 */
export type TipoRelacionLinaje =
  | "continuidad" // mismo partido (PSOE, PP, VOX, ERC, PNV, BNG…)
  | "rebranding" // cambió de marca (Amaiur → EH Bildu; CiU/DL/CDC → Junts)
  | "alianza" // concurrió o concurre en coalición (NA+ → UPN-PP)
  | "escision_o_reagrup" // reorganización múltiple (SUMAR 2023 → FA + Podemos + Compromís)
  | "sin_equivalente"; // extinto o sin candidatura en 2026 (Cs, UPyD, CUP…)

/** data/static/historico/linajes.json → `partidos[partidoId]`. */
export interface LinajePartido {
  /** Slug estable de la marca o coalición histórica: "sumar", "up", "cs", "ciu", "pp". */
  partidoId: string;
  /** Sigla tal como se presentó (se muestra siempre junto al color). */
  siglas: string;
  nombre: string;
  /** Color de aquella convocatoria (se pinta con colorPartido). */
  color: string;
  /**
   * Posición en el hemiciclo, de izquierda a derecha (menor = más a la izquierda).
   * Es una convención editorial del proyecto, documentada y la misma en todas las convocatorias.
   */
  ordenHemiciclo: number;
  relacion2026: {
    tipo: TipoRelacionLinaje;
    /** Agrupaciones del catálogo 11-26 (vacío si `sin_equivalente`). */
    agrupaciones2026: string[];
    /** Lo que se lee en la interfaz: "Hoy: FA + Podemos + Compromís", "Hoy: Junts", "Sin candidatura en 2026". */
    etiquetaCorta: string;
    detalle?: string;
  };
}

/** data/static/historico/linajes.json */
export interface CatalogoLinajes {
  convocatoriaReferencia: IdConvocatoria;
  partidos: Record<string, LinajePartido>;
}

// ----------------------------------------------------------------------------- resultado de una convocatoria

export interface TotalesConvocatoria {
  censo: number;
  /** Mesas, si la fuente lo da. */
  mesas?: number;
  votosValidos: number;
  votosBlancos: number;
  votosNulos: number;
  votosCandidaturas: number;
  abstencion: number;
  /** % sobre censo. */
  participacion: number;
}

export interface ResultadoPartidoHistorico {
  /** Clave de LinajePartido. */
  partidoId: string;
  votos: number;
  /** % sobre votos válidos. */
  porcentaje: number;
  escanos: number;
}

export interface CircunscripcionHistorica {
  ambitoId: string;
  codigo: string;
  nombre: string;
  escanosEnJuego: number;
  /** % sobre censo en la circunscripción. */
  participacion: number;
  /** Votos válidos (candidaturas + blancos) en la circunscripción. */
  votosValidos: number;
  /** partidoId → escaños (solo > 0). */
  escanos: Record<string, number>;
  /** partidoId más votado. */
  ganador: string;
  /** Resultados por partido en la circunscripción (con escaño o ≥ 1 % del voto válido). */
  partidos: ResultadoPartidoHistorico[];
}

/** Origen de la serie de evolución (HI-02 §2): se muestra SIEMPRE en la interfaz. */
export type OrigenEvolucion = "real" | "reconstruida_municipal" | "no_disponible";

export interface PuntoEvolucion {
  /** % escrutado en este corte (0..100). */
  porcEscrutado: number;
  /** Hora peninsular "21:35", solo en series reales. */
  hora?: string;
  /** partidoId → escaños en este corte (partidos con escaño en algún punto). */
  escanos: Record<string, number>;
}

export interface EvolucionEscrutinio {
  origen: OrigenEvolucion;
  /** Una o dos frases que se muestran bajo la gráfica. */
  notaMetodologica: string;
  /** Ordenados por porcEscrutado; el último es 100 y coincide con el resultado oficial. */
  puntos: PuntoEvolucion[];
}

/** data/static/historico/<id>.json */
export interface ResultadoConvocatoria {
  id: IdConvocatoria;
  fecha: string;
  titulo: string;
  /** "Ministerio del Interior": se cita al pie. */
  fuente: string;
  totalEscanos: 350;
  totales: TotalesConvocatoria;
  /** Ordenados por escaños y luego votos. Incluye todos los que tienen escaño y el resto con votos. */
  partidos: ResultadoPartidoHistorico[];
  circunscripciones: CircunscripcionHistorica[];
  evolucion: EvolucionEscrutinio;
  /** Convocatoria anterior para las variaciones (null en la más antigua cargada). */
  anterior: IdConvocatoria | null;
}

// ----------------------------------------------------------------------------- vistas derivadas

export const MAYORIA_ABSOLUTA = 176;

/** Grupo de la vista «Agrupado como hoy»: suma de candidaturas históricas por equivalencia 2026. */
export interface GrupoComparado2026 {
  /** Clave estable: agrupaciones 2026 unidas por "+", o "sin-equivalente". */
  clave: string;
  etiqueta: string;
  escanos: number;
  /** partidoId históricos que lo forman. */
  partidos: string[];
}

/**
 * Agrupa los escaños de una convocatoria según su equivalencia con 2026 (vista «como hoy»).
 * Candidaturas con la misma lista de agrupaciones 2026 se suman; las sin equivalente van juntas.
 */
export function agruparComoHoy(
  partidos: readonly ResultadoPartidoHistorico[],
  linajes: Readonly<Record<string, LinajePartido>>,
): GrupoComparado2026[] {
  const grupos = new Map<string, GrupoComparado2026>();
  for (const p of partidos) {
    if (p.escanos <= 0) continue;
    const l = linajes[p.partidoId];
    const agr = l?.relacion2026.agrupaciones2026 ?? [];
    const clave =
      l && l.relacion2026.tipo !== "sin_equivalente" && agr.length
        ? [...agr].sort().join("+")
        : "sin-equivalente";
    const etiqueta =
      clave === "sin-equivalente"
        ? "Sin equivalente en 2026"
        : (l?.relacion2026.etiquetaCorta ?? p.partidoId);
    const g = grupos.get(clave) ?? { clave, etiqueta, escanos: 0, partidos: [] };
    g.escanos += p.escanos;
    g.partidos.push(p.partidoId);
    grupos.set(clave, g);
  }
  return [...grupos.values()].sort((a, b) => b.escanos - a.escanos);
}

/** Variación de un partido respecto a la convocatoria anterior (null si no se presentó). */
export function variacionEscanos(
  partidoId: string,
  actual: readonly ResultadoPartidoHistorico[],
  anterior: readonly ResultadoPartidoHistorico[] | null,
): number | null {
  if (!anterior) return null;
  const a = anterior.find((p) => p.partidoId === partidoId);
  const b = actual.find((p) => p.partidoId === partidoId);
  if (!a) return null;
  return (b?.escanos ?? 0) - a.escanos;
}
