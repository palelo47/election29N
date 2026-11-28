import { describe, expect, it } from "vitest";
import {
  computeSimulationClock,
  isSimulationEnabled,
  SIMULATION_NIGHT_START_MS,
  simulateDetalleAmbito,
  simulateEstado,
  simulateResumen,
} from "@/lib/sources";

describe("modo simulación desde las 21:00 (0 % -> 100 %)", () => {
  it("se activa solo cuando ELECTION_SIMULATION es true/1/yes", () => {
    expect(isSimulationEnabled({ ELECTION_SIMULATION: "true" })).toBe(true);
    expect(isSimulationEnabled({ ELECTION_SIMULATION: "1" })).toBe(true);
    expect(isSimulationEnabled({ ELECTION_SIMULATION: "false" })).toBe(false);
    expect(isSimulationEnabled({})).toBe(false);
  });

  it("arranca a las 21:00 Europe/Madrid (20:00Z) con 0 % escrutado y avanza monótonamente", () => {
    const startRealMs = 1_700_000_000_000;
    const config = { speed: 120, startRealMs, pollMs: 2_000 };

    const t0 = computeSimulationClock(startRealMs, config);
    const tMid = computeSimulationClock(startRealMs + 45_000, config);
    const tEnd = computeSimulationClock(startRealMs + 120_000, config);

    expect(t0.globalProgressPct).toBe(0);
    expect(Date.parse(t0.simulatedAtIso)).toBe(SIMULATION_NIGHT_START_MS);
    expect(tMid.globalProgressPct).toBeGreaterThan(0);
    expect(tMid.globalProgressPct).toBeLessThan(100);
    expect(tEnd.globalProgressPct).toBe(100);
  });

  it("en 0 % no hay votos ni escaños; en mitad del escrutinio mezcla provincias con y sin datos; en 100 % reproduce los 350 escaños oficiales de 2023", () => {
    const at0 = simulateResumen("congreso", { progressPct: 0 });
    expect(at0.modo).toBe("simulacion");
    expect(at0.nacional.porcEscrutado).toBe(0);
    expect(at0.nacional.partidos).toEqual([]);
    expect(at0.circunscripciones).toHaveLength(52);
    expect(at0.circunscripciones.every((c) => c.ganador === null)).toBe(true);

    // Al 6 % algunas provincias pequeñas ya cuentan y las grandes siguen al 0 %
    const atEarly = simulateResumen("congreso", { progressPct: 6 });
    const conDatos = atEarly.circunscripciones.filter((c) => c.porcEscrutado > 0);
    const sinDatos = atEarly.circunscripciones.filter((c) => c.porcEscrutado === 0);
    expect(conDatos.length).toBeGreaterThan(0);
    expect(sinDatos.length).toBeGreaterThan(0);
    expect(atEarly.nacional.porcEscrutado).toBeGreaterThan(0);
    expect(atEarly.nacional.porcEscrutado).toBeLessThan(20);

    // Al 50 % ya hay reparto D'Hondt en marcha en todas las circunscripciones
    const at50 = simulateResumen("congreso", { progressPct: 50 });
    const seatsAt50 = at50.nacional.partidos.reduce((s, p) => s + p.escanos, 0);
    expect(seatsAt50).toBe(350);

    // Al 100 % coincide con los 350 escaños oficiales de 2023
    const at100 = simulateResumen("congreso", { progressPct: 100 });
    expect(at100.nacional.porcEscrutado).toBe(100);
    expect(at100.nacional.partidos.reduce((s, p) => s + p.escanos, 0)).toBe(350);

    const bySiglas = Object.fromEntries(
      at100.nacional.partidos
        .filter((p) => p.escanos > 0)
        .map((p) => [at100.partidos[p.agrupacion]?.siglas ?? p.agrupacion, p.escanos]),
    );
    expect(bySiglas).toMatchObject({
      PP: 137,
      PSOE: 121,
      VOX: 33,
      SUMAR: 31,
    });
  });

  it("simula el detalle municipal de Álava y el endpoint de estado", () => {
    const estado = simulateEstado({ progressPct: 42 });
    expect(estado.abierto).toBe(true);
    expect(estado.modo).toBe("simulacion");
    expect(estado.porcEscrutado).toBe(42);

    const alava = simulateDetalleAmbito("000000000000000000000082", "congreso", {
      progressPct: 100,
    });
    expect(alava).not.toBeNull();
    expect(alava?.municipios).toHaveLength(51);
    expect(alava?.actual.porcEscrutado).toBe(100);
  });

  it("nunca supera los 350 escaños en ningún punto del escrutinio (0 % -> 100 %)", () => {
    for (let p = 0; p <= 100; p += 1) {
      const resumen = simulateResumen("congreso", { progressPct: p });
      const total = resumen.nacional.partidos.reduce((s, x) => s + x.escanos, 0);
      expect(total).toBeLessThanOrEqual(350);
    }
    for (let p = 85; p <= 100; p += 0.5) {
      const resumen = simulateResumen("congreso", { progressPct: p });
      const total = resumen.nacional.partidos.reduce((s, x) => s + x.escanos, 0);
      expect(total).toBe(350);
    }
  });
});
