import type { Convocatoria, Eleccion, Partido, Resultado, ResultadoPartido } from "@/lib/electoral";
import {
  cabeceraDesdeResumen,
  circunscripcionDesdeResultado,
  detalleProvinciaDesdeAmbito,
} from "./dashboard";
import { agrupaciones2023De } from "@/lib/partidos/equivalencias";
import { siglasVisibles } from "@/lib/partidos/siglas";
import type { RawEscrutinio, RawPartidosColorAgrup, RawScopeDataResponse } from "./schemas";
import {
  ELECCION_A_CODIGO,
  type CatalogoPartidos,
  type DetalleAmbito,
  type DetalleMunicipio,
  type MetaPartido,
  type ModoFuente,
  type ResumenCircunscripcion,
  type ResumenEnDirecto,
} from "./types";

const DEFAULT_COLOR = "#64748b";

/**
 * Candidaturas que se cuentan dentro de otra agrupación en toda la app (portada, mapa,
 * pactómetro, porras), por convocatoria. 29N: Compromís (77) suma a Frente Amplio (13) y
 * UPN-PP (67) al PP (7).
 */
export const AGRUPACIONES_FUSIONADAS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "11-26": { "77": "13", "67": "7" },
};

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value * 100) / 100));
}

function readProDef(
  pair: { pro: number; def: number } | null | undefined,
  field: "pro" | "def",
): number {
  if (!pair) return 0;
  const value = pair[field];
  return Number.isFinite(value) ? value : 0;
}

/**
 * Construye el catálogo indexado por código de candidatura y por agrupación
 * para una elección y convocatoria concreta (p. ej. "11-26" o "07-23").
 */
export function buildCatalogoPartidos(
  raw: RawPartidosColorAgrup,
  eleccion: Eleccion,
  convocatoria: Convocatoria,
): CatalogoPartidos {
  const codigoEleccion = ELECCION_A_CODIGO[eleccion];
  const porCodigo: Record<string, Partido> = {};
  const porAgrupacion: Record<string, MetaPartido> = {};

  const bloqueEleccion = raw.elecciones.find((entry) => entry.eleccion === codigoEleccion);
  const bloqueConv = bloqueEleccion?.convocatoria[convocatoria];
  if (!bloqueConv) {
    return { porCodigo, porAgrupacion };
  }

  const fusiones = AGRUPACIONES_FUSIONADAS[convocatoria] ?? {};
  for (const [codigo, original] of Object.entries(bloqueConv.partidos)) {
    const info = { ...original, agrupacion: fusiones[original.agrupacion] ?? original.agrupacion };
    const partido: Partido = {
      codigo,
      agrupacion: info.agrupacion,
      siglas: info.siglas,
      nombre: info.nombre,
      color: info.color || DEFAULT_COLOR,
    };
    porCodigo[codigo] = partido;

    // Priorizar la candidatura canónica (codigo === agrupacion) para siglas/nombre de la agrupación
    const existing = porAgrupacion[info.agrupacion];
    if (!existing || codigo === info.agrupacion) {
      porAgrupacion[info.agrupacion] = {
        siglas: siglasVisibles(convocatoria, info.agrupacion, partido.siglas),
        nombre: partido.nombre,
        color: partido.color,
      };
    }
  }

  return { porCodigo, porAgrupacion };
}

function resolveAgrupacion(codigo: string, catalogo: CatalogoPartidos): string {
  return catalogo.porCodigo[codigo]?.agrupacion ?? codigo;
}

function ensurePartidoMeta(
  target: Record<string, MetaPartido>,
  agrupacion: string,
  catalogo: CatalogoPartidos,
): void {
  if (target[agrupacion]) return;
  const meta = catalogo.porAgrupacion[agrupacion];
  if (meta) {
    target[agrupacion] = meta;
    return;
  }
  target[agrupacion] = {
    siglas: agrupacion,
    nombre: `Candidatura ${agrupacion}`,
    color: DEFAULT_COLOR,
  };
}

export interface NormalizeEscrutinioOptions {
  eleccion: Eleccion;
  convocatoria: Convocatoria;
  ambitoId: string;
  source?: "pro" | "def";
  actualizadoEn?: string;
}

/**
 * Normaliza un bloque `escrutinio` o `escrutinioAnt[0]` de la API oficial al tipo `Resultado`.
 * - Agrupa candidaturas territoriales por `agrupacion`.
 * - Excluye `partidoResto` para no contar votos/escaños dos veces.
 * - Tolera datos parciales o vacíos (0 % escrutado).
 */
export function normalizeEscrutinio(
  raw: RawEscrutinio,
  catalogo: CatalogoPartidos,
  options: NormalizeEscrutinioOptions,
): Resultado {
  const field = options.source ?? "pro";
  const tipo = field === "def" ? "definitivo" : "provisional";

  const votosValidos = readProDef(raw.votosValidos, field);
  const votosBlancos = readProDef(raw.votosBlancos, field);
  const votosNulos = readProDef(raw.votosNulos, field);
  const abstencion = readProDef(raw.abstencion, field);
  const participacion = clampPercent(readProDef(raw.participacion, field));
  const porcEscrutado = clampPercent(readProDef(raw.porcMesasEscrutadas, field));

  // Agrupar por `agrupacion` (las marcas territoriales de un mismo partido se suman)
  const agrupados = new Map<
    string,
    { codigo: string; votos: number; escanos: number; porcentajeRaw: number; count: number }
  >();

  for (const p of raw.partidos ?? []) {
    const agrupacion = resolveAgrupacion(p.codigo, catalogo);
    const votos = readProDef(p.votos, field);
    const escanos = readProDef(p.cargos, field);
    const porcentajeRaw = readProDef(p.porcentaje, field);

    const prev = agrupados.get(agrupacion);
    if (!prev) {
      agrupados.set(agrupacion, {
        codigo: p.codigo,
        votos,
        escanos,
        porcentajeRaw,
        count: 1,
      });
    } else {
      prev.votos += votos;
      prev.escanos += escanos;
      prev.porcentajeRaw += porcentajeRaw;
      prev.count += 1;
      if (p.codigo === agrupacion) {
        prev.codigo = p.codigo;
      }
    }
  }

  const partidos: ResultadoPartido[] = Array.from(agrupados.entries()).map(([agrupacion, data]) => {
    const porcentaje =
      votosValidos > 0
        ? data.count === 1 && data.porcentajeRaw > 0
          ? clampPercent(data.porcentajeRaw)
          : clampPercent((data.votos / votosValidos) * 100)
        : 0;

    return {
      agrupacion,
      codigo: data.codigo,
      votos: data.votos,
      porcentaje,
      escanos: data.escanos,
    };
  });

  partidos.sort((a, b) => {
    if (b.votos !== a.votos) return b.votos - a.votos;
    if (b.escanos !== a.escanos) return b.escanos - a.escanos;
    return a.agrupacion.localeCompare(b.agrupacion);
  });

  const fechaRaw = raw.fecha?.[field];
  const actualizadoEn = options.actualizadoEn ?? fechaRaw ?? new Date().toISOString();

  return {
    eleccion: options.eleccion,
    convocatoria: raw.convocatoria ?? options.convocatoria,
    ambitoId: options.ambitoId,
    tipo,
    porcEscrutado,
    participacion,
    votosValidos,
    votosBlancos,
    votosNulos,
    abstencion,
    partidos,
    actualizadoEn,
  };
}

/**
 * Escaños en juego de una circunscripción: `escrutinio.cargos` de la API (reparto de 2026, p. ej.
 * Madrid 38). Si faltara, se usa la suma de escaños de la convocatoria anterior.
 */
function escanosEnJuegoDe(
  item: RawScopeDataResponse["mapa"] extends (infer T)[] | null | undefined ? T : never,
): number {
  const cargos = item.escrutinio?.cargos;
  if (typeof cargos === "number" && cargos > 0) return cargos;
  const ant = item.escrutinioAnt?.[0];
  return (ant?.partidos ?? []).reduce((s, p) => s + (p.cargos?.def ?? 0), 0);
}

export interface NormalizeResumenOptions {
  eleccion: Eleccion;
  source?: "pro" | "def";
  actualizadoEn?: string;
  modo?: ModoFuente;
}

export function normalizeResumen(
  raw: RawScopeDataResponse,
  catalogoActual: CatalogoPartidos,
  catalogoAnterior: CatalogoPartidos,
  options: NormalizeResumenOptions,
): ResumenEnDirecto {
  const field = options.source ?? "pro";
  const convocatoriaActual = raw.scope.convocatoria || "11-26";
  const actualizadoEn =
    options.actualizadoEn ?? raw.scope.escrutinio.fecha?.[field] ?? new Date().toISOString();

  const nacional = normalizeEscrutinio(raw.scope.escrutinio, catalogoActual, {
    eleccion: options.eleccion,
    convocatoria: convocatoriaActual,
    ambitoId: raw.scope.id.scopeId,
    source: field,
    actualizadoEn,
  });

  const rawAnt = raw.scope.escrutinioAnt?.[0];
  const anterior = rawAnt
    ? normalizeEscrutinio(rawAnt, catalogoAnterior, {
        eleccion: options.eleccion,
        convocatoria: rawAnt.convocatoria ?? "07-23",
        ambitoId: raw.scope.id.scopeId,
        source: "def",
        actualizadoEn,
      })
    : null;

  const partidosMeta: Record<string, MetaPartido> = {};
  for (const p of nacional.partidos) {
    ensurePartidoMeta(partidosMeta, p.agrupacion, catalogoActual);
  }
  if (anterior) {
    for (const p of anterior.partidos) {
      ensurePartidoMeta(partidosMeta, p.agrupacion, catalogoAnterior);
    }
  }

  const circunscripciones: ResumenCircunscripcion[] = (raw.mapa ?? []).map((item) => {
    const res = normalizeEscrutinio(item.escrutinio, catalogoActual, {
      eleccion: options.eleccion,
      convocatoria: convocatoriaActual,
      ambitoId: item.id.scopeId,
      source: field,
      actualizadoEn,
    });

    for (const p of res.partidos) {
      ensurePartidoMeta(partidosMeta, p.agrupacion, catalogoActual);
    }

    return circunscripcionDesdeResultado(
      {
        ambitoId: item.id.scopeId,
        codigo: item.codigo,
        nombre: item.nombre,
        escanosEnJuego: escanosEnJuegoDe(item),
      },
      res,
    );
  });

  return {
    nacional,
    anterior,
    circunscripciones,
    cabecera: cabeceraDesdeResumen(nacional, anterior, circunscripciones),
    partidos: partidosMeta,
    stale: false,
    modo: options.modo ?? "directo",
  };
}

export function normalizeDetalleAmbito(
  raw: RawScopeDataResponse,
  catalogoActual: CatalogoPartidos,
  catalogoAnterior: CatalogoPartidos,
  options: NormalizeResumenOptions,
): DetalleAmbito {
  const field = options.source ?? "pro";
  const convocatoriaActual = raw.scope.convocatoria || "11-26";
  const actualizadoEn =
    options.actualizadoEn ?? raw.scope.escrutinio.fecha?.[field] ?? new Date().toISOString();

  const actual = normalizeEscrutinio(raw.scope.escrutinio, catalogoActual, {
    eleccion: options.eleccion,
    convocatoria: convocatoriaActual,
    ambitoId: raw.scope.id.scopeId,
    source: field,
    actualizadoEn,
  });

  const rawAnt = raw.scope.escrutinioAnt?.[0];
  const anterior = rawAnt
    ? normalizeEscrutinio(rawAnt, catalogoAnterior, {
        eleccion: options.eleccion,
        convocatoria: rawAnt.convocatoria ?? "07-23",
        ambitoId: raw.scope.id.scopeId,
        source: "def",
        actualizadoEn,
      })
    : null;

  const partidosMeta: Record<string, MetaPartido> = {};
  for (const p of actual.partidos) {
    ensurePartidoMeta(partidosMeta, p.agrupacion, catalogoActual);
  }
  if (anterior) {
    for (const p of anterior.partidos) {
      ensurePartidoMeta(partidosMeta, p.agrupacion, catalogoAnterior);
    }
  }

  const municipios: DetalleMunicipio[] = (raw.mapa ?? []).map((item) => {
    const res = normalizeEscrutinio(item.escrutinio, catalogoActual, {
      eleccion: options.eleccion,
      convocatoria: convocatoriaActual,
      ambitoId: item.id.scopeId,
      source: field,
      actualizadoEn,
    });

    for (const p of res.partidos) {
      ensurePartidoMeta(partidosMeta, p.agrupacion, catalogoActual);
    }

    const ganador =
      res.partidos[0] && res.partidos[0].votos > 0 ? res.partidos[0].agrupacion : null;

    return {
      ambitoId: item.id.scopeId,
      codigo: item.codigo,
      nombre: item.nombre,
      porcEscrutado: res.porcEscrutado,
      participacion: res.participacion,
      votosValidos: res.votosValidos,
      ganador,
      partidos: res.partidos.map((p) => ({
        agrupacion: p.agrupacion,
        votos: p.votos,
        porcentaje: p.porcentaje,
      })),
    };
  });

  const escanosEnJuego =
    typeof raw.scope.escrutinio.cargos === "number" && raw.scope.escrutinio.cargos > 0
      ? raw.scope.escrutinio.cargos
      : (rawAnt?.partidos ?? []).reduce((s, p) => s + (p.cargos?.def ?? 0), 0);

  const detalleProvincia = detalleProvinciaDesdeAmbito(
    {
      ambitoId: raw.scope.id.scopeId,
      codigo: raw.scope.codigo,
      nombre: raw.scope.nombre,
      escanosEnJuego,
    },
    actual,
    anterior,
    // Si la convocatoria anterior es otra (2023 frente al 29N), los códigos de agrupación cambian.
    anterior && anterior.convocatoria !== actual.convocatoria ? agrupaciones2023De : undefined,
  );

  return {
    ambito: {
      id: raw.scope.id.scopeId,
      codigo: raw.scope.codigo,
      nombre: raw.scope.nombre,
    },
    actual,
    anterior,
    detalleProvincia,
    municipios,
    partidos: partidosMeta,
    stale: false,
    modo: options.modo ?? "directo",
  };
}
