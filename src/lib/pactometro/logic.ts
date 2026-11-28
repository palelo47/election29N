import { ESCANOS_CONGRESO, evaluarBloque, mayoriaAbsoluta } from "@/lib/electoral/mayorias";
import { ordenarIdeologicamente } from "@/lib/partidos/orden";
import type { MetaPartido, ResumenEnDirecto } from "@/lib/sources/types";
import {
  EQUIVALENCIA_2023,
  PACTOS_PREDEFINIDOS,
  PARAMETROS_URL,
  SIGLAS_URL,
  type EstadoPactometro,
  type OrigenEscanos,
  type PactoPredefinido,
  type PartidoPactometro,
  type ResultadoPactometro,
  type SeleccionPactometro,
  type VotoPactometro,
} from "./types";

/**
 * Aliases aceptados en la URL además de `SIGLAS_URL` (por ejemplo `SUMAR` → agrupación `13` FA,
 * `EH_BILDU`/`EHBILDU` → `133`, `CCA` → `28`, `JXCAT` → `42`).
 */
const ALIAS_SIGLA_URL: Readonly<Record<string, string>> = {
  SUMAR: "13",
  FRENTEAMPLIO: "13",
  EHBILDU: "133",
  EAJPNV: "70",
  CCA: "28",
  JXCAT: "42",
  UPNPP: "67",
  TERUELEXISTE: "21",
};

const SIGLA_A_CLAVE: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [clave, sigla] of Object.entries(SIGLAS_URL)) {
    map.set(sigla.toUpperCase(), clave);
  }
  for (const [alias, clave] of Object.entries(ALIAS_SIGLA_URL)) {
    if (!map.has(alias)) map.set(alias, clave);
  }
  return map;
})();

/** Estado inicial vacío (directo, nada decidido, vista normal). */
export function estadoInicialPactometro(): EstadoPactometro {
  return {
    origen: "directo",
    seleccion: {},
    pantallaGrande: false,
  };
}

/**
 * Asigna un voto (`si` | `no` | `abstencion`) a un partido.
 * Si ya tenía ese mismo voto, lo quita y lo deja sin decidir (comportamiento de toque en móvil).
 */
export function alternarVoto(
  seleccion: SeleccionPactometro,
  clave: string,
  voto: VotoPactometro,
): SeleccionPactometro {
  const siguiente: Record<string, VotoPactometro> = { ...seleccion };
  if (siguiente[clave] === voto) {
    delete siguiente[clave];
  } else {
    siguiente[clave] = voto;
  }
  return siguiente;
}

/** Limpia toda la selección. */
export function reiniciarSeleccion(): SeleccionPactometro {
  return {};
}

/**
 * Aplica un pacto predefinido: los partidos de `pacto.si` pasan a `si` y el resto de partidos
 * presentes en el Congreso pasan a `no` (respetando `pacto.no` si viene explícito).
 */
export function aplicarPactoPredefinido(
  pacto: PactoPredefinido,
  partidos: readonly Pick<PartidoPactometro, "clave">[],
): SeleccionPactometro {
  const siSet = new Set(pacto.si);
  const noExplicito = pacto.no ? new Set(pacto.no) : null;
  const seleccion: Record<string, VotoPactometro> = {};

  for (const clave of pacto.si) {
    seleccion[clave] = "si";
  }

  for (const p of partidos) {
    if (siSet.has(p.clave)) {
      seleccion[p.clave] = "si";
    } else if (!noExplicito || noExplicito.has(p.clave)) {
      seleccion[p.clave] = "no";
    }
  }

  return seleccion;
}

/**
 * Calcula sumas de Sí, No, Abstención, Sin decidir, cuántos faltan para 176 y el desenlace
 * de investidura en 1.ª votación (mayoría absoluta ≥ 176) o 2.ª votación (más síes que noes).
 */
export function evaluarPactometro(
  partidos: readonly Pick<PartidoPactometro, "clave" | "escanos">[],
  seleccion: SeleccionPactometro,
  totalEscanos = ESCANOS_CONGRESO,
): ResultadoPactometro {
  const escanosPorClave: Record<string, number> = {};
  let totalAsignados = 0;

  for (const p of partidos) {
    const n = Number.isFinite(p.escanos) && p.escanos > 0 ? Math.round(p.escanos) : 0;
    escanosPorClave[p.clave] = (escanosPorClave[p.clave] ?? 0) + n;
    totalAsignados += n;
  }

  const siIds: string[] = [];
  const noIds: string[] = [];
  const absIds: string[] = [];

  for (const [clave, voto] of Object.entries(seleccion)) {
    if (voto === "si") siIds.push(clave);
    else if (voto === "no") noIds.push(clave);
    else if (voto === "abstencion") absIds.push(clave);
  }

  const evalSi = evaluarBloque(escanosPorClave, siIds, totalEscanos);
  const evalNo = evaluarBloque(escanosPorClave, noIds, totalEscanos);
  const evalAbs = evaluarBloque(escanosPorClave, absIds, totalEscanos);

  const mayoria = mayoriaAbsoluta(totalEscanos);
  const sinDecidir = Math.max(
    0,
    totalAsignados - evalSi.escanos - evalNo.escanos - evalAbs.escanos,
  );

  const desenlace: ResultadoPactometro["desenlace"] =
    evalSi.escanos >= mayoria ? "primera" : evalSi.escanos > evalNo.escanos ? "segunda" : "no-sale";

  return {
    si: evalSi.escanos,
    no: evalNo.escanos,
    abstencion: evalAbs.escanos,
    sinDecidir,
    faltanParaMayoria: evalSi.faltan,
    desenlace,
  };
}

/** Detecta si la selección actual coincide con alguno de los pactos predefinidos. */
export function identificarPactoActivo(
  partidos: readonly Pick<PartidoPactometro, "clave">[],
  seleccion: SeleccionPactometro,
  pactos: readonly PactoPredefinido[] = PACTOS_PREDEFINIDOS,
): PactoPredefinido | null {
  const clavesActuales = Object.keys(seleccion);
  if (clavesActuales.length === 0) return null;

  for (const pacto of pactos) {
    const esperada = aplicarPactoPredefinido(pacto, partidos);
    const clavesEsperadas = Object.keys(esperada);
    if (clavesEsperadas.length !== clavesActuales.length) continue;
    const coincide = clavesEsperadas.every((k) => seleccion[k] === esperada[k]);
    if (coincide) return pacto;
  }
  return null;
}

/**
 * Reconcilia una nueva lista de partidos en directo con la selección actual:
 * - Actualiza los escaños de cada partido sin perder su voto.
 * - Si un partido seleccionado se queda sin escaños (0) o desaparece del reparto temporal,
 *   se mantiene en la lista con `escanos: 0` usando sus metadatos previos para no perder la selección.
 * - Devuelve la lista ordenada ideológicamente (`ordenarIdeologicamente`).
 */
export function reconciliarPartidosDirecto(
  nuevos: readonly PartidoPactometro[],
  seleccion: SeleccionPactometro,
  anteriores: readonly PartidoPactometro[] = [],
): PartidoPactometro[] {
  const mapa = new Map<string, PartidoPactometro>();

  for (const p of nuevos) {
    mapa.set(p.clave, { ...p, escanos: Math.max(0, Math.round(p.escanos)) });
  }

  const metaPrevia = new Map(anteriores.map((p) => [p.clave, p]));

  for (const clave of Object.keys(seleccion)) {
    if (!mapa.has(clave)) {
      const prev = metaPrevia.get(clave);
      mapa.set(clave, {
        clave,
        siglas: prev?.siglas ?? SIGLAS_URL[clave] ?? clave,
        color: prev?.color ?? null,
        escanos: 0,
      });
    }
  }

  return ordenarIdeologicamente([...mapa.values()], (p) => p.clave);
}

/**
 * Convierte un `ResumenEnDirecto` (`/api/live/resumen`) en la lista de `PartidoPactometro`
 * normalizada a claves 11-26 y ordenada ideológicamente.
 *
 * - En `"directo"`: usa `resumen.nacional.partidos` (si viene de simulación 2023, traduce las
 *   agrupaciones 07-23 con `EQUIVALENCIA_2023` cuando proceda).
 * - En `"resultado-2023"`: usa `resumen.anterior` (convocatoria `07-23`) traduciendo sus claves
 *   con `EQUIVALENCIA_2023` y conservando las siglas de 2023 (p. ej. `SUMAR`).
 */
export function partidosDesdeResumen(
  resumen: Pick<ResumenEnDirecto, "nacional" | "anterior" | "partidos" | "modo">,
  origen: OrigenEscanos,
): PartidoPactometro[] {
  const fuente = origen === "resultado-2023" ? resumen.anterior : resumen.nacional;
  if (!fuente) return [];

  const usaEquivalencia2023 =
    origen === "resultado-2023" ||
    fuente.convocatoria === "07-23" ||
    fuente.convocatoria === "11-26-sim";

  const acumulados = new Map<string, PartidoPactometro>();

  for (const p of fuente.partidos) {
    if (p.escanos <= 0) continue;
    const clave = usaEquivalencia2023
      ? (EQUIVALENCIA_2023[p.agrupacion] ?? p.agrupacion)
      : p.agrupacion;
    const meta: MetaPartido | undefined = resumen.partidos[p.agrupacion];
    const existente = acumulados.get(clave);
    if (existente) {
      existente.escanos += p.escanos;
    } else {
      acumulados.set(clave, {
        clave,
        siglas: meta?.siglas ?? SIGLAS_URL[clave] ?? clave,
        color: meta?.color ?? null,
        escanos: p.escanos,
      });
    }
  }

  return ordenarIdeologicamente([...acumulados.values()], (p) => p.clave);
}

// ----------------------------------------------------------------------------- URL compartible

function parseListaSiglas(raw: string | null): string[] {
  if (!raw) return [];
  const claves: string[] = [];
  for (const token of raw.split(",")) {
    const normalizado = token
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    if (!normalizado) continue;
    const clave = SIGLA_A_CLAVE.get(normalizado);
    if (clave) claves.push(clave);
  }
  return claves;
}

/**
 * Lee el estado del pactómetro desde `URLSearchParams` (o query string).
 * Ignora siglas desconocidas y valores no válidos sin lanzar errores.
 * Precedencia si una sigla se repite en varios parámetros: `si` > `no` > `abstencion`.
 */
export function estadoDesdeSearchParams(input: URLSearchParams | string): EstadoPactometro {
  const params = typeof input === "string" ? new URLSearchParams(input) : input;

  const origenRaw = params.get(PARAMETROS_URL.origen)?.trim().toLowerCase();
  const origen: OrigenEscanos = origenRaw === "2023" ? "resultado-2023" : "directo";

  const pantallaRaw = params.get(PARAMETROS_URL.pantallaGrande)?.trim().toLowerCase();
  const pantallaGrande = pantallaRaw === "1" || pantallaRaw === "true";

  const seleccion: Record<string, VotoPactometro> = {};

  for (const clave of parseListaSiglas(params.get(PARAMETROS_URL.abstencion))) {
    seleccion[clave] = "abstencion";
  }
  for (const clave of parseListaSiglas(params.get(PARAMETROS_URL.no))) {
    seleccion[clave] = "no";
  }
  for (const clave of parseListaSiglas(params.get(PARAMETROS_URL.si))) {
    seleccion[clave] = "si";
  }

  return { origen, seleccion, pantallaGrande };
}

/**
 * Serializa el estado del pactómetro a `URLSearchParams` limpios y deterministas
 * (omite valores por defecto y ordena siglas ideológicamente).
 */
export function estadoASearchParams(estado: EstadoPactometro): URLSearchParams {
  const params = new URLSearchParams();

  const ordenarSiglas = (voto: VotoPactometro): string[] => {
    const claves = Object.entries(estado.seleccion)
      .filter(([, v]) => v === voto)
      .map(([clave]) => clave);
    const ordenadas = ordenarIdeologicamente(claves, (c) => c);
    return ordenadas
      .map((clave) => SIGLAS_URL[clave])
      .filter((sigla): sigla is string => Boolean(sigla));
  };

  const si = ordenarSiglas("si");
  const no = ordenarSiglas("no");
  const abs = ordenarSiglas("abstencion");

  if (si.length > 0) params.set(PARAMETROS_URL.si, si.join(","));
  if (no.length > 0) params.set(PARAMETROS_URL.no, no.join(","));
  if (abs.length > 0) params.set(PARAMETROS_URL.abstencion, abs.join(","));
  if (estado.origen === "resultado-2023") params.set(PARAMETROS_URL.origen, "2023");
  if (estado.pantallaGrande) params.set(PARAMETROS_URL.pantallaGrande, "1");

  return params;
}
