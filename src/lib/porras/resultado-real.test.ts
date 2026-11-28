import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildCatalogoPartidos,
  normalizeResumen,
  rawPartidosColorAgrupSchema,
  rawScopeDataResponseSchema,
  simulateResumen,
  type ResumenEnDirecto,
} from "@/lib/sources";
import { getResultadoRealPorra, resultadoRealDesdeResumen } from "./resultado-real";

function loadSample(filename: string): unknown {
  return JSON.parse(
    readFileSync(path.join(process.cwd(), "data", "samples", "29n", filename), "utf8"),
  ) as unknown;
}

/** Resumen mínimo con agrupaciones de 2026, como el de la noche. */
function resumenDirecto(): ResumenEnDirecto {
  const prov = (codigo: string, escanosEnJuego: number, porc: number, e: Record<string, number>) =>
    ({ codigo, escanosEnJuego, porcEscrutado: porc, escanos: e }) as never;
  return {
    modo: "directo",
    stale: false,
    cabecera: {
      porcEscrutado: 80,
      escanos: {
        "7": 130,
        "67": 2,
        "1": 110,
        "6": 50,
        "13": 23,
        "42": 6,
        "43": 7,
        "70": 5,
        "133": 17,
      },
      actualizadoEn: "2026-11-29T21:30:00.000Z",
    },
    circunscripciones: [
      prov("08", 32, 70, { "1": 12, "43": 5, "42": 4, "7": 4, "6": 4, "13": 3 }),
      prov("17", 6, 90, { "1": 2, "43": 1, "42": 2, "7": 1 }),
      prov("25", 4, 90, { "1": 1, "43": 1, "42": 1, "7": 1 }),
      prov("43", 6, 90, { "1": 2, "43": 1, "42": 1, "7": 1, "6": 1 }),
      prov("28", 37, 99, { "7": 20, "1": 10 }),
    ],
  } as unknown as ResumenEnDirecto;
}

describe("resultadoRealDesdeResumen", () => {
  it("España: escaños nacionales por opción (UPN-PP suma en PP, el resto en Regionalistas)", () => {
    const r = resultadoRealDesdeResumen("espana", resumenDirecto());
    expect(r.porOpcion).toEqual({ pp: 132, psoe: 110, vox: 50, fa: 23, regionalistas: 35 });
    expect(r.porcEscrutado).toBe(80);
    expect(r.hayDatos).toBe(true);
    expect(r.actualizadoEn).toBe("2026-11-29T21:30:00.000Z");
  });

  it("Catalunya: suma solo las 4 provincias catalanas y pondera el escrutado por escaños", () => {
    const r = resultadoRealDesdeResumen("catalunya", resumenDirecto());
    expect(r.porOpcion).toEqual({ psc: 17, erc: 8, junts: 8, pp: 7, vox: 5, comuns: 3, otros: 0 });
    expect(Object.values(r.porOpcion).reduce((s, n) => s + n, 0)).toBe(48);
    expect(r.porcEscrutado).toBeCloseTo((70 * 32 + 90 * 16) / 48, 6);
  });

  it("con la muestra oficial a 0 % no hay datos", () => {
    const rawPartidos = rawPartidosColorAgrupSchema.parse(loadSample("getPartidosColorAgrup.json"));
    const raw = rawScopeDataResponseSchema.parse(
      loadSample("getScopeData-espana-noche-provincias.json"),
    );
    const resumen = normalizeResumen(
      raw,
      buildCatalogoPartidos(rawPartidos, "congreso", "11-26"),
      buildCatalogoPartidos(rawPartidos, "congreso", "07-23"),
      { eleccion: "congreso", source: "pro" },
    );
    for (const tipo of ["espana", "catalunya"] as const) {
      const r = resultadoRealDesdeResumen(tipo, resumen);
      expect(r.hayDatos).toBe(false);
      expect(r.porcEscrutado).toBe(0);
    }
  });

  it("simulación al 100 %: traduce las agrupaciones de 2023 y reparte todos los escaños", () => {
    const resumen = simulateResumen("congreso", { progressPct: 100 });
    const es = resultadoRealDesdeResumen("espana", resumen);
    expect(Object.values(es.porOpcion).reduce((s, n) => s + n, 0)).toBe(350);
    expect(es.porOpcion.pp).toBeGreaterThan(100);
    expect(es.porOpcion.psoe).toBeGreaterThan(100);
    expect(es.porOpcion.fa).toBeGreaterThan(0);
    expect(es.hayDatos).toBe(true);
    expect(es.modo).toBe("simulacion");

    const cat = resultadoRealDesdeResumen("catalunya", resumen);
    expect(Object.values(cat.porOpcion).reduce((s, n) => s + n, 0)).toBe(48);
    expect(cat.porOpcion.psc).toBeGreaterThan(0);
    expect(cat.porOpcion.erc).toBeGreaterThan(0);
    expect(cat.porOpcion.junts).toBeGreaterThan(0);
    expect(cat.porcEscrutado).toBe(100);
  });

  it("simulación al 0 %: sin datos", () => {
    const r = resultadoRealDesdeResumen("espana", simulateResumen("congreso", { progressPct: 0 }));
    expect(r.hayDatos).toBe(false);
  });
});

describe("getResultadoRealPorra", () => {
  it("lee el directo (simulación) con el mismo servicio que la portada", async () => {
    const r = await getResultadoRealPorra("catalunya", {
      env: { ELECTION_SIMULATION: "true" },
      simulation: { progressPct: 100 },
    });
    expect(r.modo).toBe("simulacion");
    expect(Object.values(r.porOpcion).reduce((s, n) => s + n, 0)).toBe(48);
  });
});
