import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildCatalogoPartidos,
  normalizeResumen,
  rawPartidosColorAgrupSchema,
  rawScopeDataResponseSchema,
} from "@/lib/sources";
import { agrupaciones2023De } from "@/lib/partidos/equivalencias";
import {
  cabeceraDesdeResumen,
  circunscripcionDesdeResultado,
  detalleProvinciaDesdeAmbito,
} from "./dashboard";
import { simulateResumen } from "./simulator";

function loadSample(filename: string): unknown {
  return JSON.parse(
    readFileSync(path.join(process.cwd(), "data", "samples", "29n", filename), "utf8"),
  ) as unknown;
}

const base = { ambitoId: "x", codigo: "99", nombre: "Prueba", escanosEnJuego: 2 };
const partido = (agrupacion: string, votos: number, porcentaje: number, escanos: number) => ({
  agrupacion,
  codigo: agrupacion,
  votos,
  porcentaje,
  escanos,
});

describe("circunscripción del resumen (contrato DS-01)", () => {
  it("calcula escaños, porcentajes, líder y más votado", () => {
    const c = circunscripcionDesdeResultado(base, {
      porcEscrutado: 50,
      participacion: 63.2,
      partidos: [partido("7", 4000, 40, 1), partido("1", 4300, 43, 1), partido("6", 900, 9, 0)],
    });
    expect(c.escanos).toEqual({ "7": 1, "1": 1 });
    expect(c.porcentajes).toEqual({ "7": 40, "1": 43, "6": 9 });
    expect(c.ganador).toBe("1");
    // Empate a 1 escaño: desempata el más votado (PSOE) y se marca.
    expect(c.lider).toEqual({ agrupacion: "1", escanos: 1, porcentaje: 43, empateEnEscanos: true });
    expect(c.participacion).toBe(63.2);
  });

  it("sin votos escrutados no hay líder ni participación", () => {
    const c = circunscripcionDesdeResultado(base, {
      porcEscrutado: 0,
      participacion: 0,
      partidos: [partido("7", 0, 0, 0)],
    });
    expect(c.lider).toBeNull();
    expect(c.ganador).toBeNull();
    expect(c.participacion).toBe(0);
    expect(c.porcentajes).toEqual({});
  });

  it("la cabecera cuenta circunscripciones con datos y lleva la participación de 2023", () => {
    const cab = cabeceraDesdeResumen(
      {
        porcEscrutado: 12.5,
        participacion: 61,
        partidos: [partido("7", 10, 50, 3), partido("1", 9, 45, 0)],
        actualizadoEn: "2026-11-29T20:30:00Z",
      },
      { participacion: 66.59 },
      [{ porcEscrutado: 0 }, { porcEscrutado: 4 }, { porcEscrutado: 100 }],
    );
    expect(cab).toEqual({
      porcEscrutado: 12.5,
      circunscripcionesConDatos: 2,
      totalCircunscripciones: 52,
      participacion: 61,
      participacion2023: 66.59,
      escanos: { "7": 3 },
      actualizadoEn: "2026-11-29T20:30:00Z",
    });
  });
});

describe("resumen real de la API (muestra del 28/11, 0 % escrutado)", () => {
  const rawPartidos = rawPartidosColorAgrupSchema.parse(loadSample("getPartidosColorAgrup.json"));
  const raw = rawScopeDataResponseSchema.parse(
    loadSample("getScopeData-espana-noche-provincias.json"),
  );
  const resumen = normalizeResumen(
    raw,
    buildCatalogoPartidos(rawPartidos, "congreso", "11-26"),
    buildCatalogoPartidos(rawPartidos, "congreso", "07-23"),
    { eleccion: "congreso" },
  );

  it("los escaños en juego son los de 2026 y suman 350", () => {
    const porNombre = Object.fromEntries(resumen.circunscripciones.map((c) => [c.codigo, c]));
    expect(resumen.circunscripciones).toHaveLength(52);
    expect(resumen.circunscripciones.reduce((s, c) => s + c.escanosEnJuego, 0)).toBe(350);
    expect(porNombre["28"]?.escanosEnJuego).toBe(38); // Madrid: 37 en 2023, 38 en 2026
    expect(porNombre["51"]?.escanosEnJuego).toBe(1); // Ceuta
  });

  it("antes del escrutinio: sin líder, 0 de 52 con datos y participación de 2023 para comparar", () => {
    expect(resumen.circunscripciones.every((c) => c.lider === null)).toBe(true);
    expect(resumen.cabecera.circunscripcionesConDatos).toBe(0);
    expect(resumen.cabecera.totalCircunscripciones).toBe(52);
    expect(resumen.cabecera.participacion2023).toBeCloseTo(66.59, 2);
  });
});

describe("simulador: mismos campos que la fuente real", () => {
  it("a mitad de noche entrega líder por provincia, cabecera coherente y 350 escaños en juego", () => {
    const r = simulateResumen("congreso", { progressPct: 60 });
    expect(r.circunscripciones.reduce((s, c) => s + c.escanosEnJuego, 0)).toBe(350);
    expect(r.cabecera.circunscripcionesConDatos).toBe(
      r.circunscripciones.filter((c) => c.porcEscrutado > 0).length,
    );
    const conDatos = r.circunscripciones.filter((c) => c.porcEscrutado > 0);
    expect(conDatos.length).toBeGreaterThan(0);
    for (const c of conDatos) expect(c.lider).not.toBeNull();
  });
});

describe("detalle de provincia: comparación con 2023", () => {
  const actual2026 = {
    porcEscrutado: 50,
    participacion: 64,
    actualizadoEn: "2026-11-29T21:00:00Z",
    partidos: [partido("1", 5000, 40, 3), partido("7", 4000, 32, 2), partido("13", 1000, 8, 0)],
  };
  const anterior2023 = {
    participacion: 66,
    partidos: [partido("2", 4800, 38, 3), partido("5", 4500, 35, 2), partido("10", 1500, 12, 1)],
  };

  it("con datos reales traduce los códigos 2026 → 2023 (PSOE 1↔2, PP 7↔5, FA 13↔SUMAR 10)", () => {
    const d = detalleProvinciaDesdeAmbito(
      { ...base, escanosEnJuego: 5 },
      actual2026,
      anterior2023,
      agrupaciones2023De,
    );
    const por = Object.fromEntries(d.partidos.map((p) => [p.agrupacion, p]));
    expect(por["1"]).toMatchObject({ escanos2023: 3, porcentaje2023: 38 });
    expect(por["7"]).toMatchObject({ escanos2023: 2, porcentaje2023: 35 });
    expect(por["13"]).toMatchObject({ escanos2023: 1, porcentaje2023: 12 });
  });

  it("sin traducción cruzaría mal los códigos (por eso el normalizador la pasa)", () => {
    const d = detalleProvinciaDesdeAmbito({ ...base, escanosEnJuego: 5 }, actual2026, anterior2023);
    expect(d.partidos.find((p) => p.agrupacion === "1")?.escanos2023).toBeNull();
  });
});
