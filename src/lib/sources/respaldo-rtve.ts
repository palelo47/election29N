/**
 * Fuente de respaldo del directo: los JSON públicos de resultados de RTVE.
 *
 * RTVE los genera con los ficheros de resultados provisionales que Interior entrega a los
 * medios (otro canal y otra CDN que la API de la web oficial), así que siguen ahí si la API
 * oficial cae o nos bloquea desde Vercel y desde el PC del Plan B. `mapa.json` trae España y
 * las 52 circunscripciones con votos, % y escaños por candidatura; `cod_candidatura` es el
 * mismo código de candidatura de 2026 que usa la API oficial (PSOE 1, PP 7, VOX 6…).
 *
 * Para reutilizar el normalizador oficial, se rellena una plantilla con la forma de la API
 * (`data/static/directo/plantilla-respaldo.json`: ids de ámbito, escaños en juego y 2023,
 * sacada de la muestra oficial del 28/11) con las cifras de RTVE.
 */

import { z } from "zod";
import catalogoRespaldo from "../../../data/samples/29n/getPartidosColorAgrup.json";
import plantilla from "../../../data/static/directo/plantilla-respaldo.json";
import { FALLBACK_OFFICIAL_USER_AGENT } from "./official-client";
import {
  rawPartidosColorAgrupSchema,
  rawScopeDataResponseSchema,
  type RawEscrutinio,
  type RawPartidosColorAgrup,
  type RawScopeDataResponse,
} from "./schemas";

export const RTVE_MAPA_URL_POR_DEFECTO =
  "https://resultados-elecciones.rtve.es/datos/congreso/2026/11/mapa/2026-mapa.json";

const rtvePartidoSchema = z.object({
  cod_candidatura: z.union([z.number(), z.string()]).transform(String),
  votos: z.number(),
  porcentaje: z.number(),
  escanos: z.number(),
});

const rtveZonaSchema = z.object({
  id_provincia: z.union([z.number(), z.string()]).transform(Number),
  nombre: z.string(),
  escrutado: z.number(),
  participacion: z.number(),
  escanos_total: z.number().optional(),
  partidos: z.array(rtvePartidoSchema),
});

export const rtveMapaSchema = z.object({
  mapa: z.object({ zonas: z.array(rtveZonaSchema).min(1) }),
});

export type RtveMapa = z.infer<typeof rtveMapaSchema>;
type RtveZona = z.infer<typeof rtveZonaSchema>;

/** id_provincia de España en el JSON de RTVE. */
const ESPANA_RTVE = 99;

const pd = (n: number) => ({ pro: n, def: n });

function escrutinioDesdeZona(zona: RtveZona, cargos: number, fechaIso: string): RawEscrutinio {
  const partidos = zona.partidos.filter((p) => p.votos > 0 || p.escanos > 0);
  const votos = partidos.reduce((s, p) => s + p.votos, 0);
  return {
    fecha: { pro: fechaIso, def: fechaIso },
    porcMesasEscrutadas: pd(zona.escrutado),
    participacion: pd(zona.participacion),
    votosValidos: pd(votos),
    votosPartidos: pd(votos),
    cargos,
    partidos: partidos.map((p) => ({
      codigo: p.cod_candidatura,
      cargos: pd(p.escanos),
      votos: pd(p.votos),
      porcentaje: pd(p.porcentaje),
    })),
  };
}

/**
 * Convierte el `mapa.json` de RTVE en la respuesta de `getScopeData` (España con sus 52
 * circunscripciones) que espera `normalizeResumen()`. Las circunscripciones que RTVE no trae
 * se quedan sin escrutar.
 */
export function rtveARawScope(mapa: RtveMapa, fechaIso: string): RawScopeDataResponse {
  const base = rawScopeDataResponseSchema.parse(plantilla);
  const porCodigo = new Map(mapa.mapa.zonas.map((z) => [z.id_provincia, z]));
  const espana = porCodigo.get(ESPANA_RTVE);
  if (!espana) throw new Error("RTVE: falta la zona de España");

  return {
    scope: {
      ...base.scope,
      escrutinio: escrutinioDesdeZona(espana, base.scope.escrutinio.cargos ?? 350, fechaIso),
    },
    mapa: (base.mapa ?? []).map((item) => {
      const zona = porCodigo.get(Number(item.codigo));
      const cargos = item.escrutinio.cargos ?? zona?.escanos_total ?? 0;
      return {
        ...item,
        escrutinio: zona
          ? escrutinioDesdeZona(zona, cargos, fechaIso)
          : { cargos, porcMesasEscrutadas: pd(0), partidos: [] },
      };
    }),
  };
}

/** Catálogo de candidaturas guardado (28/11), por si la API oficial tampoco lo sirve. */
export function catalogoPartidosRespaldo(): RawPartidosColorAgrup {
  return rawPartidosColorAgrupSchema.parse(catalogoRespaldo);
}

export interface RespaldoRtveOptions {
  url?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/** Descarga y valida el `mapa.json` de RTVE. */
export async function fetchMapaRtve(options: RespaldoRtveOptions = {}): Promise<RtveMapa> {
  const url = options.url ?? process.env.RTVE_MAPA_URL ?? RTVE_MAPA_URL_POR_DEFECTO;
  const res = await (options.fetchImpl ?? fetch)(url, {
    headers: { Accept: "application/json", "User-Agent": FALLBACK_OFFICIAL_USER_AGENT },
    cache: "no-store",
    signal: AbortSignal.timeout(options.timeoutMs ?? 8_000),
  });
  if (!res.ok) throw new Error(`RTVE devolvió HTTP ${res.status}`);
  return rtveMapaSchema.parse(await res.json());
}
