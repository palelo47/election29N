import { readFileSync } from "node:fs";
import path from "node:path";
import { simulateDetalleAmbito, simulateResumen } from "./simulator";
import type { DetalleAmbito, ResumenEnDirecto } from "./types";

/**
 * Escenarios reproducibles del dashboard general (DS-03) para tests unitarios, E2E y maquetas.
 * Los ficheros JSON estáticos viven en `data/samples/dashboard/`.
 */
export const DASHBOARD_FIXTURE_SCENARIOS = {
  resumen0: {
    fichero: "resumen-0.json",
    descripcion: "Antes de las 21:00 (0 % escrutado, 0 de 52 circunscripciones con datos).",
    progressPct: 0,
  },
  resumen35: {
    fichero: "resumen-35.json",
    descripcion: "Primera hora (50 de 52 con datos; Canarias aún al 0 %).",
    progressPct: 35,
  },
  resumen50: {
    fichero: "resumen-50.json",
    descripcion: "Media noche (52 de 52 con datos, 350 escaños repartidos).",
    progressPct: 50,
  },
  resumen100: {
    fichero: "resumen-100.json",
    descripcion: "Escrutinio completo (100 %, 350 escaños con reparto 2026).",
    progressPct: 100,
  },
  provinciaMadrid50: {
    fichero: "provincia-madrid-50.json",
    descripcion: "Madrid (38 escaños en 2026 vs 37 en 2023) a mitad de noche.",
    scopeId: "000000000000000000000b0e",
    progressPct: 50,
  },
  provinciaEmpate100: {
    fichero: "provincia-empate-100.json",
    descripcion: "Badajoz al 100 % con empate en escaños (2-2) desempatado por votos.",
    scopeId: "000000000000000000000276",
    progressPct: 100,
  },
  provinciaCeuta100: {
    fichero: "provincia-ceuta-100.json",
    descripcion: "Ceuta al 100 % (circunscripción uninominal de 1 escaño).",
    scopeId: "00000000000000000000140a",
    progressPct: 100,
  },
  provinciaMelilla100: {
    fichero: "provincia-melilla-100.json",
    descripcion: "Melilla al 100 % (circunscripción uninominal de 1 escaño).",
    scopeId: "00000000000000000000146e",
    progressPct: 100,
  },
  provinciaCanariasSinDatos35: {
    fichero: "provincia-canarias-sin-datos-35.json",
    descripcion: "Las Palmas al 0 % cuando España va por la primera hora (simProgress=35).",
    scopeId: "000000000000000000000dca",
    progressPct: 35,
  },
} as const;

export type DashboardFixtureKey = keyof typeof DASHBOARD_FIXTURE_SCENARIOS;

const FIXTURES_DIR = path.join(process.cwd(), "data", "samples", "dashboard");

export function loadDashboardResumenFixture(
  key: "resumen0" | "resumen35" | "resumen50" | "resumen100",
): ResumenEnDirecto {
  const file = DASHBOARD_FIXTURE_SCENARIOS[key].fichero;
  return JSON.parse(readFileSync(path.join(FIXTURES_DIR, file), "utf8")) as ResumenEnDirecto;
}

export function loadDashboardProvinciaFixture(
  key:
    | "provinciaMadrid50"
    | "provinciaEmpate100"
    | "provinciaCeuta100"
    | "provinciaMelilla100"
    | "provinciaCanariasSinDatos35",
): DetalleAmbito {
  const file = DASHBOARD_FIXTURE_SCENARIOS[key].fichero;
  return JSON.parse(readFileSync(path.join(FIXTURES_DIR, file), "utf8")) as DetalleAmbito;
}

export function generateAllDashboardFixtures(): Record<string, ResumenEnDirecto | DetalleAmbito> {
  const out: Record<string, ResumenEnDirecto | DetalleAmbito> = {
    [DASHBOARD_FIXTURE_SCENARIOS.resumen0.fichero]: simulateResumen("congreso", {
      progressPct: DASHBOARD_FIXTURE_SCENARIOS.resumen0.progressPct,
    }),
    [DASHBOARD_FIXTURE_SCENARIOS.resumen35.fichero]: simulateResumen("congreso", {
      progressPct: DASHBOARD_FIXTURE_SCENARIOS.resumen35.progressPct,
    }),
    [DASHBOARD_FIXTURE_SCENARIOS.resumen50.fichero]: simulateResumen("congreso", {
      progressPct: DASHBOARD_FIXTURE_SCENARIOS.resumen50.progressPct,
    }),
    [DASHBOARD_FIXTURE_SCENARIOS.resumen100.fichero]: simulateResumen("congreso", {
      progressPct: DASHBOARD_FIXTURE_SCENARIOS.resumen100.progressPct,
    }),
  };

  for (const key of [
    "provinciaMadrid50",
    "provinciaEmpate100",
    "provinciaCeuta100",
    "provinciaMelilla100",
    "provinciaCanariasSinDatos35",
  ] as const) {
    const spec = DASHBOARD_FIXTURE_SCENARIOS[key];
    const detalle = simulateDetalleAmbito(spec.scopeId, "congreso", {
      progressPct: spec.progressPct,
    });
    if (!detalle) {
      throw new Error(`No se pudo generar fixture de provincia para ${key} (${spec.scopeId})`);
    }
    out[spec.fichero] = detalle;
  }

  return out;
}
