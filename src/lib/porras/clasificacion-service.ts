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
  CLAVES_PORRAS,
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
    };
  }

  const resultado = await (deps.obtenerResultado ?? obtenerResultadoConMemo)(porra.tipo);
  return {
    ...cabecera,
    fuente: "directo",
    finalizadaEn: null,
    resultado,
    clasificacion: resultado.hayDatos
      ? calcularClasificacion(porra.tipo, detalle.participaciones, resultado.porOpcion)
      : null,
  };
}
