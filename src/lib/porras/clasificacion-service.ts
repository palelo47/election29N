/**
 * Clasificación de una porra para el admin (PR-11 «seguir porra», PR-12 «finalizar»).
 *
 * En directo: participaciones + resultado real actual (`getResultadoRealPorra`) +
 * `calcularClasificacion`, al vuelo. Si la porra está finalizada, devuelve la foto guardada.
 */

import { getPorraDetalleAdmin, type AdminPorrasDeps } from "./admin-service";
import { getPorrasKv, type PorrasKv } from "./redis";
import { getResultadoRealPorra, type ResultadoRealPorra } from "./resultado-real";
import { calcularClasificacion } from "./scoring";
import {
  CIERRE_POR_DEFECTO,
  CLAVES_PORRAS,
  TIPOS_PORRA,
  type ClasificacionPorraAdmin,
  type FinalPorra,
  type TipoPorra,
} from "./types";

export type ObtenerResultadoReal = (tipo: TipoPorra) => Promise<ResultadoRealPorra>;

export interface ClasificacionDeps extends AdminPorrasDeps {
  /** Por defecto, el directo con una memoria de `MEMO_RESULTADO_MS`. */
  obtenerResultado?: ObtenerResultadoReal;
}

/**
 * El admin pregunta cada pocos segundos; el directo no cambia tan rápido y cada lectura puede
 * ir a la API oficial. Se guarda el resultado de cada tipo unos segundos por instancia.
 */
export const MEMO_RESULTADO_MS = 10_000;
const memo = new Map<TipoPorra, { at: number; valor: Promise<ResultadoRealPorra> }>();

export function resetMemoResultadoForTest(): void {
  memo.clear();
}

export const obtenerResultadoConMemo: ObtenerResultadoReal = (tipo) => {
  const ahora = Date.now();
  const previo = memo.get(tipo);
  if (previo && ahora - previo.at < MEMO_RESULTADO_MS) return previo.valor;
  const valor = getResultadoRealPorra(tipo);
  memo.set(tipo, { at: ahora, valor });
  // Si falla, que la próxima petición lo vuelva a intentar.
  valor.catch(() => memo.delete(tipo));
  return valor;
};

/**
 * Hasta el cierre de los colegios (20:00 de Madrid del 29N) la API oficial no publica
 * escrutinio: si falla antes de esa hora no es una caída, es que aún no hay elecciones.
 */
export const INICIO_ESCRUTINIO_MS = Date.parse(CIERRE_POR_DEFECTO);

/** Resultado vacío para cuando la fuente oficial todavía no tiene datos. */
export function resultadoSinEscrutinio(tipo: TipoPorra, nowMs: number): ResultadoRealPorra {
  return {
    tipo,
    porOpcion: Object.fromEntries(TIPOS_PORRA[tipo].opciones.map((o) => [o.id, 0])),
    porcEscrutado: 0,
    hayDatos: false,
    actualizadoEn: new Date(nowMs).toISOString(),
    modo: "directo",
    stale: false,
  };
}

/**
 * Lee el resultado real. Antes del inicio del escrutinio, un fallo de la fuente oficial se
 * convierte en «sin escrutinio oficial»; después, es un error real y se propaga (503).
 */
async function leerResultado(
  tipo: TipoPorra,
  obtener: ObtenerResultadoReal,
  nowMs: number,
): Promise<{ resultado: ResultadoRealPorra; motivo: "sin_escrutinio_oficial" | null }> {
  try {
    const resultado = await obtener(tipo);
    const antesDeLaNoche = nowMs < INICIO_ESCRUTINIO_MS && resultado.modo === "directo";
    return {
      resultado,
      motivo: !resultado.hayDatos && antesDeLaNoche ? "sin_escrutinio_oficial" : null,
    };
  } catch (err) {
    if (nowMs < INICIO_ESCRUTINIO_MS) {
      return { resultado: resultadoSinEscrutinio(tipo, nowMs), motivo: "sin_escrutinio_oficial" };
    }
    throw err;
  }
}

export async function readFinalPorra(kv: PorrasKv, id: string): Promise<FinalPorra | null> {
  const raw = await kv.get(CLAVES_PORRAS.final(id));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as FinalPorra;
  } catch {
    return null;
  }
}

/** null si la porra no existe (o el id no es un UUID v4). */
export async function getClasificacionPorraAdmin(
  id: string,
  deps: ClasificacionDeps = {},
): Promise<ClasificacionPorraAdmin | null> {
  const kv = deps.kv ?? getPorrasKv(deps.env);
  const detalle = await getPorraDetalleAdmin(id, { ...deps, kv });
  if (!detalle) return null;

  const { porra } = detalle;
  const cabecera = {
    porra: { id: porra.id, nombre: porra.nombre, tipo: porra.tipo, abierta: detalle.abierta },
    participantes: detalle.participantes,
  };

  const final = await readFinalPorra(kv, porra.id);
  if (final) {
    return {
      ...cabecera,
      fuente: "final",
      finalizadaEn: final.finalizadaEn,
      resultado: final.resultado,
      clasificacion: final.clasificacion,
      motivoSinDatos: null,
    };
  }

  const { resultado, motivo } = await leerResultado(
    porra.tipo,
    deps.obtenerResultado ?? obtenerResultadoConMemo,
    (deps.nowMs ?? Date.now)(),
  );
  return {
    ...cabecera,
    fuente: "directo",
    finalizadaEn: null,
    resultado,
    clasificacion: resultado.hayDatos
      ? calcularClasificacion(porra.tipo, detalle.participaciones, resultado.porOpcion)
      : null,
    motivoSinDatos: motivo,
  };
}

export type FinalizarPorraResult =
  | { ok: true; status: 201; final: FinalPorra }
  | { ok: false; status: 404; error: "no_encontrada" }
  | { ok: false; status: 409; error: "ya_finalizada"; final: FinalPorra }
  | { ok: false; status: 409; error: "sin_datos" };

/**
 * Finaliza la porra (PR-12): guarda una foto inmutable con el resultado real de ahora y la
 * clasificación completa, y la cierra a nuevas participaciones. Finalizar dos veces no cambia
 * la foto; sin datos de escrutinio no se puede finalizar.
 */
export async function finalizarPorraAdmin(
  id: string,
  deps: ClasificacionDeps = {},
): Promise<FinalizarPorraResult> {
  const kv = deps.kv ?? getPorrasKv(deps.env);
  const nowMs = (deps.nowMs ?? Date.now)();

  const detalle = await getPorraDetalleAdmin(id, { ...deps, kv });
  if (!detalle) return { ok: false, status: 404, error: "no_encontrada" };

  const existente = await readFinalPorra(kv, detalle.porra.id);
  if (existente) return { ok: false, status: 409, error: "ya_finalizada", final: existente };

  // Al finalizar se lee el directo sin la memoria, para congelar el dato más reciente.
  const { resultado } = await leerResultado(
    detalle.porra.tipo,
    deps.obtenerResultado ?? getResultadoRealPorra,
    nowMs,
  );
  if (!resultado.hayDatos) return { ok: false, status: 409, error: "sin_datos" };

  const nowIso = new Date(nowMs).toISOString();
  // Primero se cierra, para que no entre ninguna participación después de la foto.
  await kv.set(
    CLAVES_PORRAS.porra(detalle.porra.id),
    JSON.stringify({ ...detalle.porra, cerradaManualmente: true, actualizadaEn: nowIso }),
  );
  const final: FinalPorra = {
    porraId: detalle.porra.id,
    finalizadaEn: nowIso,
    resultado,
    clasificacion: calcularClasificacion(
      detalle.porra.tipo,
      (await getPorraDetalleAdmin(id, { ...deps, kv }))?.participaciones ?? detalle.participaciones,
      resultado.porOpcion,
    ),
  };
  await kv.set(CLAVES_PORRAS.final(detalle.porra.id), JSON.stringify(final));
  return { ok: true, status: 201, final };
}
