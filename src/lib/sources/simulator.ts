import { readFileSync } from "node:fs";
import path from "node:path";
import {
  repartoDHondt,
  UMBRAL_CONGRESO,
  type Eleccion,
  type Escanos,
  type Resultado,
  type ResultadoPartido,
} from "@/lib/electoral";
import {
  cabeceraDesdeResumen,
  circunscripcionDesdeResultado,
  detalleProvinciaDesdeAmbito,
} from "./dashboard";
import { buildCatalogoPartidos, normalizeEscrutinio } from "./normalizer";
import {
  rawPartidosColorAgrupSchema,
  rawScopeDataResponseSchema,
  type RawScopeDataResponse,
} from "./schemas";
import {
  ESPANA_SCOPE_ID,
  type CatalogoPartidos,
  type DetalleAmbito,
  type DetalleMunicipio,
  type EstadoEnDirecto,
  type MetaPartido,
  type ResumenCircunscripcion,
  type ResumenEnDirecto,
} from "./types";

/** Inicio oficial del escrutinio simulado: 29/11/2026 a las 21:00 Europe/Madrid (20:00Z). */
export const SIMULATION_NIGHT_START_MS = Date.parse("2026-11-29T20:00:00.000Z");
/** Duración simulada de la noche electoral: 3,5 h (21:00 -> 00:30). */
export const SIMULATION_NIGHT_DURATION_SECONDS = 3.5 * 60 * 60;
export const DEFAULT_SIMULATION_SPEED = 60;
export const DEFAULT_SIMULATION_POLL_MS = 2_000;

const ALAVA_SCOPE_ID = "000000000000000000000082";
/** Provincias canarias (cierre de colegios una hora más tarde: 21:00 peninsular). */
const CANARIAS_DELAY_BY_CODE: Readonly<Record<string, number>> = {
  "35": 0.36, // Las Palmas
  "38": 0.39, // Santa Cruz de Tenerife
};

export interface SimulationConfig {
  /** Multiplicador de velocidad respecto al tiempo real (p. ej. 60 => 3,5 h en 3,5 min). */
  speed: number;
  /** Momento real (epoch ms) en que empezó el reloj de simulación. */
  startRealMs: number;
  /** Intervalo de polling sugerido al cliente en modo simulación. */
  pollMs: number;
}

interface ProvinceBaseline {
  ambitoId: string;
  codigo: string;
  nombre: string;
  /** Escaños en juego en 2026 (escrutinio.cargos; suma exacta 350). */
  escanos: number;
  /** Resultado simulado al 100 % proyectado sobre el reparto de escaños de 2026. */
  resultadoFinal: Resultado;
  /** Resultado oficial definitivo de 2023 (para comparativa `anterior`). */
  resultadoAnterior2023: Resultado;
  /** Offset de arranque [0..0.39] para simular circunscripciones que empiezan más tarde. */
  phaseDelay: number;
  /** Velocidad relativa de escrutinio de la provincia (las pequeñas escrutan antes). */
  speedFactor: number;
}

interface SimulationDataset {
  catalogo2023: CatalogoPartidos;
  nacionalFinal: Resultado;
  provincias: ProvinceBaseline[];
  alavaDetalleFinal: {
    scopeId: string;
    codigo: string;
    nombre: string;
    actualFinal: Resultado;
    municipiosFinal: Array<{
      ambitoId: string;
      codigo: string;
      nombre: string;
      resultado: Resultado;
      phaseDelay: number;
    }>;
  };
}

let cachedDataset: SimulationDataset | null = null;
const processBootMs = Date.now();

export function isSimulationEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const explicit = env.ELECTION_SIMULATION?.trim().toLowerCase();
  if (explicit === "true" || explicit === "1" || explicit === "yes") return true;
  if (explicit === "false" || explicit === "0" || explicit === "no") return false;
  return env.LIVE_SOURCE?.trim().toLowerCase() === "simulacion";
}

export function getSimulationConfig(
  env: Record<string, string | undefined> = process.env,
): SimulationConfig {
  const speedRaw = Number(env.SIMULATION_SPEED);
  const speed = Number.isFinite(speedRaw) && speedRaw > 0 ? speedRaw : DEFAULT_SIMULATION_SPEED;

  const pollRaw = Number(env.SIMULATION_POLL_MS);
  const pollMs = Number.isFinite(pollRaw) && pollRaw >= 500 ? pollRaw : DEFAULT_SIMULATION_POLL_MS;

  const startIso = env.SIMULATION_START_ISO?.trim();
  const parsedStart = startIso ? Date.parse(startIso) : Number.NaN;
  const startRealMs = Number.isFinite(parsedStart) ? parsedStart : processBootMs;

  return { speed, startRealMs, pollMs };
}

/**
 * Curva sigmoide normalizada [0..1] -> [0..1], con f(0) = 0 y f(1) = 1.
 * Reproduce el arranque lento a las 21:00, subida rápida entre 21:30 y 22:45 y cola final hasta 00:30.
 */
function countingCurve(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const k = 7.5;
  const mid = 0.38;
  const sig = (x: number) => 1 / (1 + Math.exp(-k * (x - mid)));
  const min = sig(0);
  const max = sig(1);
  return (sig(t) - min) / (max - min);
}

/**
 * Calcula el progreso global [0..100] y la hora simulada desde las 21:00.
 */
export function computeSimulationClock(
  nowMs: number,
  config: SimulationConfig,
  progressOverridePct?: number,
): { globalProgressPct: number; simulatedAtIso: string; elapsedSimSeconds: number } {
  if (progressOverridePct !== undefined) {
    const clamped = Math.max(0, Math.min(100, progressOverridePct));
    const elapsedSimSeconds = Math.round((clamped / 100) * SIMULATION_NIGHT_DURATION_SECONDS);
    return {
      globalProgressPct: Math.round(clamped * 100) / 100,
      simulatedAtIso: new Date(SIMULATION_NIGHT_START_MS + elapsedSimSeconds * 1000).toISOString(),
      elapsedSimSeconds,
    };
  }

  const elapsedRealSeconds = Math.max(0, (nowMs - config.startRealMs) / 1000);
  const elapsedSimSeconds = Math.min(
    SIMULATION_NIGHT_DURATION_SECONDS,
    elapsedRealSeconds * config.speed,
  );
  const fraction = elapsedSimSeconds / SIMULATION_NIGHT_DURATION_SECONDS;
  const globalProgressPct = Math.round(countingCurve(fraction) * 10_000) / 100;

  return {
    globalProgressPct,
    simulatedAtIso: new Date(SIMULATION_NIGHT_START_MS + elapsedSimSeconds * 1000).toISOString(),
    elapsedSimSeconds: Math.round(elapsedSimSeconds),
  };
}

function deterministicHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function loadJsonFixture(filename: string): unknown {
  const fullPath = path.join(process.cwd(), "data", "samples", "29n", filename);
  return JSON.parse(readFileSync(fullPath, "utf8")) as unknown;
}

function getSimulationDataset(): SimulationDataset {
  if (cachedDataset) return cachedDataset;

  const rawPartidos = rawPartidosColorAgrupSchema.parse(
    loadJsonFixture("getPartidosColorAgrup.json"),
  );
  const rawProvincias: RawScopeDataResponse = rawScopeDataResponseSchema.parse(
    loadJsonFixture("getScopeData-espana-noche-provincias.json"),
  );
  const rawAlava: RawScopeDataResponse = rawScopeDataResponseSchema.parse(
    loadJsonFixture("getScopeData-alava-noche-municipios.json"),
  );

  const catalogo2023 = buildCatalogoPartidos(rawPartidos, "congreso", "07-23");

  const rawNacAnt = rawProvincias.scope.escrutinioAnt?.[0];
  if (!rawNacAnt) {
    throw new Error("Fixture de simulación sin escrutinioAnt nacional");
  }

  const endSimIso = new Date(
    SIMULATION_NIGHT_START_MS + SIMULATION_NIGHT_DURATION_SECONDS * 1000,
  ).toISOString();

  const nacionalFinal = normalizeEscrutinio(rawNacAnt, catalogo2023, {
    eleccion: "congreso",
    convocatoria: "07-23",
    ambitoId: ESPANA_SCOPE_ID,
    source: "def",
    actualizadoEn: endSimIso,
  });

  const provincias: ProvinceBaseline[] = (rawProvincias.mapa ?? []).map((item) => {
    const rawAnt = item.escrutinioAnt?.[0] ?? item.escrutinio.escrutinioAnt?.[0];
    if (!rawAnt) {
      throw new Error(`Fixture de simulación sin escrutinioAnt para ${item.nombre}`);
    }
    const resultadoAnterior2023 = normalizeEscrutinio(rawAnt, catalogo2023, {
      eleccion: "congreso",
      convocatoria: "07-23",
      ambitoId: item.id.scopeId,
      source: "def",
      actualizadoEn: endSimIso,
    });

    const escanos2023 = resultadoAnterior2023.partidos.reduce((sum, p) => sum + p.escanos, 0);
    // Usamos el reparto oficial de escaños en juego de 2026 (Madrid 38, Cádiz 8; suma exacta 350).
    const escanos =
      typeof item.escrutinio.cargos === "number" && item.escrutinio.cargos > 0
        ? item.escrutinio.cargos
        : (rawAnt.cargos ?? escanos2023);

    // Si la circunscripción cambió de escaños entre 2023 y 2026 (Madrid 37->38, Cádiz 9->8),
    // recalculamos los escaños finales con D'Hondt para que el 100 % cuadre exactamente a 350.
    let resultadoFinal = resultadoAnterior2023;
    if (escanos !== escanos2023 && escanos > 0 && resultadoAnterior2023.votosValidos > 0) {
      const reparto2026 = repartoDHondt(
        resultadoAnterior2023.partidos.map((p) => ({ id: p.agrupacion, votos: p.votos })),
        escanos,
        { votosValidos: resultadoAnterior2023.votosValidos, umbral: UMBRAL_CONGRESO },
      );
      resultadoFinal = {
        ...resultadoAnterior2023,
        partidos: resultadoAnterior2023.partidos
          .map((p) => ({
            ...p,
            escanos: reparto2026[p.agrupacion] ?? 0,
          }))
          .sort((a, b) => b.escanos - a.escanos || b.votos - a.votos),
      };
    }

    // Circunscripciones más grandes arrancan más tarde y escrutan más despacio;
    // Canarias (35, 38) arranca tras el primer tercio porque cierra una hora más tarde.
    const sizeNorm = Math.min(1, escanos / 38);
    const jitter = deterministicHash(item.id.scopeId) * 0.12;
    const canariasDelay = CANARIAS_DELAY_BY_CODE[item.codigo];
    const phaseDelay = canariasDelay ?? Math.round((0.01 + sizeNorm * 0.16 + jitter) * 1000) / 1000;
    const speedFactor = canariasDelay !== undefined ? 1.15 : 1.18 - sizeNorm * 0.28;

    return {
      ambitoId: item.id.scopeId,
      codigo: item.codigo,
      nombre: item.nombre,
      escanos,
      resultadoFinal,
      resultadoAnterior2023,
      phaseDelay,
      speedFactor,
    };
  });

  const rawAlavaAnt = rawAlava.scope.escrutinioAnt?.[0];
  if (!rawAlavaAnt) {
    throw new Error("Fixture de simulación de Álava sin escrutinioAnt");
  }

  const alavaActualFinal = normalizeEscrutinio(rawAlavaAnt, catalogo2023, {
    eleccion: "congreso",
    convocatoria: "07-23",
    ambitoId: rawAlava.scope.id.scopeId,
    source: "def",
    actualizadoEn: endSimIso,
  });

  const municipiosFinal = (rawAlava.mapa ?? []).map((m) => {
    const mAnt = m.escrutinioAnt?.[0] ?? m.escrutinio.escrutinioAnt?.[0] ?? m.escrutinio;
    return {
      ambitoId: m.id.scopeId,
      codigo: m.codigo,
      nombre: m.nombre,
      resultado: normalizeEscrutinio(mAnt, catalogo2023, {
        eleccion: "congreso",
        convocatoria: "07-23",
        ambitoId: m.id.scopeId,
        source: "def",
        actualizadoEn: endSimIso,
      }),
      phaseDelay: Math.round(deterministicHash(m.id.scopeId) * 0.16 * 1000) / 1000,
    };
  });

  cachedDataset = {
    catalogo2023,
    nacionalFinal,
    provincias,
    alavaDetalleFinal: {
      scopeId: rawAlava.scope.id.scopeId,
      codigo: rawAlava.scope.codigo,
      nombre: rawAlava.scope.nombre,
      actualFinal: alavaActualFinal,
      municipiosFinal,
    },
  };

  return cachedDataset;
}

function computeLocalProgress(globalFrac: number, phaseDelay: number, speedFactor: number): number {
  if (globalFrac <= 0) return 0;
  if (globalFrac >= 1) return 1;
  if (globalFrac <= phaseDelay) return 0;
  const scaled = ((globalFrac - phaseDelay) / (1 - phaseDelay)) * speedFactor;
  return Math.max(0, Math.min(1, scaled));
}

function interpolateResultado(
  baseline: Resultado,
  localFrac: number,
  escanosEnJuego: number | null,
  actualizadoEn: string,
  seed: string,
): Resultado {
  if (localFrac <= 0) {
    return {
      ...baseline,
      convocatoria: "11-26-sim",
      tipo: "provisional",
      porcEscrutado: 0,
      participacion: 0,
      votosValidos: 0,
      votosBlancos: 0,
      votosNulos: 0,
      abstencion: 0,
      partidos: [],
      actualizadoEn,
    };
  }

  if (localFrac >= 1) {
    return {
      ...baseline,
      convocatoria: "11-26-sim",
      tipo: "provisional",
      porcEscrutado: 100,
      actualizadoEn,
    };
  }

  // Sesgo rural/urbano suave al inicio que desaparece por completo al llegar al 100 %
  const fade = 1 - localFrac;
  const rawPartidos = baseline.partidos.map((p) => {
    const bias = (deterministicHash(`${seed}:${p.agrupacion}`) - 0.5) * 0.14 * fade;
    const votos = Math.max(0, Math.round(p.votos * localFrac * (1 + bias)));
    return { ...p, votos };
  });

  const votosBlancos = Math.round(baseline.votosBlancos * localFrac);
  const votosNulos = Math.round(baseline.votosNulos * localFrac);
  const abstencion = Math.round(baseline.abstencion * localFrac);
  const sumPartidos = rawPartidos.reduce((s, p) => s + p.votos, 0);
  const votosValidos = sumPartidos + votosBlancos;

  const reparto: Escanos =
    escanosEnJuego && escanosEnJuego > 0 && votosValidos > 0
      ? repartoDHondt(
          rawPartidos.map((p) => ({ id: p.agrupacion, votos: p.votos })),
          escanosEnJuego,
          { votosValidos, umbral: UMBRAL_CONGRESO },
        )
      : {};

  const partidos: ResultadoPartido[] = rawPartidos
    .map((p) => ({
      agrupacion: p.agrupacion,
      codigo: p.codigo,
      votos: p.votos,
      porcentaje: votosValidos > 0 ? Math.round((p.votos / votosValidos) * 10_000) / 100 : 0,
      escanos: reparto[p.agrupacion] ?? 0,
    }))
    .sort((a, b) => b.votos - a.votos || b.escanos - a.escanos);

  return {
    ...baseline,
    convocatoria: "11-26-sim",
    tipo: "provisional",
    porcEscrutado: Math.round(localFrac * 10_000) / 100,
    participacion: Math.round(baseline.participacion * (0.94 + 0.06 * localFrac) * 100) / 100,
    votosValidos,
    votosBlancos,
    votosNulos,
    abstencion,
    partidos,
    actualizadoEn,
  };
}

export interface SimulateOptions {
  nowMs?: number;
  progressPct?: number;
  config?: SimulationConfig;
}

export function simulateResumen(
  eleccion: Eleccion = "congreso",
  options: SimulateOptions = {},
): ResumenEnDirecto {
  const dataset = getSimulationDataset();
  const config = options.config ?? getSimulationConfig();
  const { globalProgressPct, simulatedAtIso } = computeSimulationClock(
    options.nowMs ?? Date.now(),
    config,
    options.progressPct,
  );

  const globalFrac = globalProgressPct / 100;
  const partidosMeta: Record<string, MetaPartido> = {};

  const circunscripciones: ResumenCircunscripcion[] = [];
  const totalVotosPorAgrup = new Map<string, { codigo: string; votos: number; escanos: number }>();

  let totalVotosValidos = 0;
  let totalVotosBlancos = 0;
  let totalVotosNulos = 0;
  let totalAbstencion = 0;
  let weightedPorcNum = 0;
  let weightedPorcDen = 0;

  for (const prov of dataset.provincias) {
    const localFrac = computeLocalProgress(globalFrac, prov.phaseDelay, prov.speedFactor);
    const resProv = interpolateResultado(
      prov.resultadoFinal,
      localFrac,
      prov.escanos,
      simulatedAtIso,
      prov.ambitoId,
    );

    totalVotosValidos += resProv.votosValidos;
    totalVotosBlancos += resProv.votosBlancos;
    totalVotosNulos += resProv.votosNulos;
    totalAbstencion += resProv.abstencion;

    const weight = Math.max(1, prov.resultadoFinal.votosValidos);
    weightedPorcNum += resProv.porcEscrutado * weight;
    weightedPorcDen += weight;

    for (const p of resProv.partidos) {
      const meta = dataset.catalogo2023.porAgrupacion[p.agrupacion];
      if (meta) partidosMeta[p.agrupacion] = meta;

      const prev = totalVotosPorAgrup.get(p.agrupacion);
      if (!prev) {
        totalVotosPorAgrup.set(p.agrupacion, {
          codigo: p.codigo,
          votos: p.votos,
          escanos: p.escanos,
        });
      } else {
        prev.votos += p.votos;
        prev.escanos += p.escanos;
      }
    }

    circunscripciones.push(
      circunscripcionDesdeResultado(
        {
          ambitoId: prov.ambitoId,
          codigo: prov.codigo,
          nombre: prov.nombre,
          escanosEnJuego: prov.escanos,
        },
        resProv,
      ),
    );
  }

  for (const p of dataset.nacionalFinal.partidos) {
    const meta = dataset.catalogo2023.porAgrupacion[p.agrupacion];
    if (meta) partidosMeta[p.agrupacion] = meta;
  }

  const partidosNacional: ResultadoPartido[] = Array.from(totalVotosPorAgrup.entries())
    .map(([agrupacion, data]) => ({
      agrupacion,
      codigo: data.codigo,
      votos: data.votos,
      porcentaje:
        totalVotosValidos > 0 ? Math.round((data.votos / totalVotosValidos) * 10_000) / 100 : 0,
      escanos: data.escanos,
    }))
    .sort((a, b) => b.escanos - a.escanos || b.votos - a.votos);

  const porcEscrutadoNacional =
    globalFrac <= 0
      ? 0
      : globalFrac >= 1
        ? 100
        : Math.round((weightedPorcNum / weightedPorcDen) * 100) / 100;

  const participacionNacional =
    totalVotosValidos + totalVotosNulos + totalAbstencion > 0
      ? Math.round(
          ((totalVotosValidos + totalVotosNulos) /
            (totalVotosValidos + totalVotosNulos + totalAbstencion)) *
            10_000,
        ) / 100
      : 0;

  const nacional: Resultado = {
    eleccion,
    convocatoria: "11-26-sim",
    ambitoId: ESPANA_SCOPE_ID,
    tipo: "provisional",
    porcEscrutado: porcEscrutadoNacional,
    participacion: participacionNacional,
    votosValidos: totalVotosValidos,
    votosBlancos: totalVotosBlancos,
    votosNulos: totalVotosNulos,
    abstencion: totalAbstencion,
    partidos: partidosNacional,
    actualizadoEn: simulatedAtIso,
  };

  return {
    nacional,
    anterior: { ...dataset.nacionalFinal, eleccion },
    circunscripciones,
    cabecera: cabeceraDesdeResumen(nacional, dataset.nacionalFinal, circunscripciones),
    partidos: partidosMeta,
    stale: false,
    modo: "simulacion",
  };
}

export function simulateDetalleAmbito(
  scopeId: string,
  eleccion: Eleccion = "congreso",
  options: SimulateOptions = {},
): DetalleAmbito | null {
  const dataset = getSimulationDataset();
  const config = options.config ?? getSimulationConfig();
  const { globalProgressPct, simulatedAtIso } = computeSimulationClock(
    options.nowMs ?? Date.now(),
    config,
    options.progressPct,
  );
  const globalFrac = globalProgressPct / 100;

  const prov = dataset.provincias.find((p) => p.ambitoId === scopeId || p.codigo === scopeId);
  if (!prov) return null;

  const localFrac = computeLocalProgress(globalFrac, prov.phaseDelay, prov.speedFactor);
  const actual = interpolateResultado(
    prov.resultadoFinal,
    localFrac,
    prov.escanos,
    simulatedAtIso,
    prov.ambitoId,
  );

  const partidosMeta: Record<string, MetaPartido> = {};
  for (const p of [...actual.partidos, ...prov.resultadoAnterior2023.partidos]) {
    const meta = dataset.catalogo2023.porAgrupacion[p.agrupacion];
    if (meta) partidosMeta[p.agrupacion] = meta;
  }

  let municipios: DetalleMunicipio[] = [];
  if (prov.ambitoId === ALAVA_SCOPE_ID) {
    municipios = dataset.alavaDetalleFinal.municipiosFinal.map((m) => {
      const mFrac = computeLocalProgress(globalFrac, m.phaseDelay, 1.05);
      const resM = interpolateResultado(m.resultado, mFrac, null, simulatedAtIso, m.ambitoId);
      for (const p of resM.partidos) {
        const meta = dataset.catalogo2023.porAgrupacion[p.agrupacion];
        if (meta) partidosMeta[p.agrupacion] = meta;
      }
      return {
        ambitoId: m.ambitoId,
        codigo: m.codigo,
        nombre: m.nombre,
        porcEscrutado: resM.porcEscrutado,
        participacion: resM.participacion,
        votosValidos: resM.votosValidos,
        ganador:
          resM.partidos[0] && resM.partidos[0].votos > 0 ? resM.partidos[0].agrupacion : null,
        partidos: resM.partidos.map((p) => ({
          agrupacion: p.agrupacion,
          votos: p.votos,
          porcentaje: p.porcentaje,
        })),
      };
    });
  }

  const actualConEleccion: Resultado = { ...actual, eleccion };
  const anteriorConEleccion: Resultado = { ...prov.resultadoAnterior2023, eleccion };
  const detalleProvincia = detalleProvinciaDesdeAmbito(
    {
      ambitoId: prov.ambitoId,
      codigo: prov.codigo,
      nombre: prov.nombre,
      escanosEnJuego: prov.escanos,
    },
    actualConEleccion,
    anteriorConEleccion,
  );

  return {
    ambito: {
      id: prov.ambitoId,
      codigo: prov.codigo,
      nombre: prov.nombre,
    },
    actual: actualConEleccion,
    anterior: anteriorConEleccion,
    detalleProvincia,
    municipios,
    partidos: partidosMeta,
    stale: false,
    modo: "simulacion",
  };
}

export function simulateEstado(options: SimulateOptions = {}): EstadoEnDirecto {
  const config = options.config ?? getSimulationConfig();
  const { globalProgressPct, simulatedAtIso } = computeSimulationClock(
    options.nowMs ?? Date.now(),
    config,
    options.progressPct,
  );

  return {
    abierto: true,
    fase: globalProgressPct >= 100 ? 3 : globalProgressPct > 0 ? 2 : 1,
    version: Math.floor(globalProgressPct * 10),
    pollMs: config.pollMs,
    actualizadoEn: simulatedAtIso,
    modo: "simulacion",
    porcEscrutado: globalProgressPct,
    stale: false,
  };
}
