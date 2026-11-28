import { readFileSync } from "node:fs";
import path from "node:path";
import {
  CatalogoLinajesSchema,
  IdConvocatoriaSchema,
  IndiceHistoricoSchema,
  ResultadoConvocatoriaSchema,
} from "./schemas";
import type {
  CatalogoLinajes,
  IdConvocatoria,
  IndiceHistorico,
  ResultadoConvocatoria,
} from "./types";

const HISTORICO_DIR = path.join(process.cwd(), "data", "static", "historico");

let cacheIndice: IndiceHistorico | null = null;
let cacheLinajes: CatalogoLinajes | null = null;
const cacheConvocatorias = new Map<IdConvocatoria, ResultadoConvocatoria>();

function readJson(fileName: string): unknown {
  const fullPath = path.join(HISTORICO_DIR, fileName);
  return JSON.parse(readFileSync(fullPath, "utf8"));
}

/** Devuelve el índice de convocatorias históricas (de la más reciente a la más antigua). */
export function getIndiceHistorico(): IndiceHistorico {
  if (!cacheIndice) {
    cacheIndice = IndiceHistoricoSchema.parse(readJson("index.json"));
  }
  return cacheIndice;
}

/** Devuelve el catálogo de linajes (rebrandings, alianzas y equivalencias con 2026). */
export function getLinajesHistoricos(): CatalogoLinajes {
  if (!cacheLinajes) {
    cacheLinajes = CatalogoLinajesSchema.parse(readJson("linajes.json"));
  }
  return cacheLinajes;
}

/**
 * Carga bajo demanda el resultado de una convocatoria histórica validado con Zod.
 * Devuelve `null` si el identificador no tiene el formato MM-AA o no figura en `index.json`.
 */
export function getConvocatoriaHistorica(id: string): ResultadoConvocatoria | null {
  const parsedId = IdConvocatoriaSchema.safeParse(id);
  if (!parsedId.success) return null;

  const cleanId = parsedId.data;
  const cached = cacheConvocatorias.get(cleanId);
  if (cached) return cached;

  const indice = getIndiceHistorico();
  const entry = indice.convocatorias.find((c) => c.id === cleanId);
  if (!entry) return null;

  const resultado = ResultadoConvocatoriaSchema.parse(readJson(entry.fichero));
  cacheConvocatorias.set(cleanId, resultado);
  return resultado;
}

/**
 * Carga una convocatoria junto con su convocatoria anterior (si existe), lista para calcular
 * variaciones de participación y escaños sin exponer ficheros adicionales al cliente.
 */
export function getConvocatoriaConAnterior(id: string): {
  convocatoria: ResultadoConvocatoria;
  anterior: ResultadoConvocatoria | null;
} | null {
  const convocatoria = getConvocatoriaHistorica(id);
  if (!convocatoria) return null;
  const anterior = convocatoria.anterior ? getConvocatoriaHistorica(convocatoria.anterior) : null;
  return { convocatoria, anterior };
}

/** Limpia la caché en memoria (útil en tests). */
export function resetHistoricoCache(): void {
  cacheIndice = null;
  cacheLinajes = null;
  cacheConvocatorias.clear();
}
