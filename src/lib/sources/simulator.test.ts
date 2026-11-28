import { describe, expect, it } from "vitest";
import {
  computeSimulationClock,
  isSimulationEnabled,
  SIMULATION_NIGHT_START_MS,
  simulateDetalleAmbito,
  simulateEstado,
  simulateResumen,
} from "@/lib/sources";
import {
  generateAllDashboardFixtures,
  loadDashboardProvinciaFixture,
  loadDashboardResumenFixture,
} from "./dashboard-fixtures";

describe("modo simulación desde las 21:00 (0 % -> 100 %)", () => {
  it("se activa solo cuando ELECTION_SIMULATION es true/1/yes o LIVE_SOURCE=simulacion", () => {
    expect(isSimulationEnabled({ ELECTION_SIMULATION: "true" })).toBe(true);
    expect(isSimulationEnabled({ ELECTION_SIMULATION: "1" })).toBe(true);
    expect(isSimulationEnabled({ LIVE_SOURCE: "simulacion" })).toBe(true);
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

  it("usa el reparto de escaños en juego de 2026 (Madrid 38, Cádiz 8, Ceuta/Melilla 1) sumando 350", () => {
    const at100 = simulateResumen("congreso", { progressPct: 100 });
    const porCodigo = Object.fromEntries(at100.circunscripciones.map((c) => [c.codigo, c]));

    expect(at100.circunscripciones).toHaveLength(52);
    expect(at100.circunscripciones.reduce((s, c) => s + c.escanosEnJuego, 0)).toBe(350);
    expect(porCodigo["28"]?.escanosEnJuego).toBe(38);
    expect(porCodigo["11"]?.escanosEnJuego).toBe(8);
    expect(porCodigo["51"]?.escanosEnJuego).toBe(1);
    expect(porCodigo["52"]?.escanosEnJuego).toBe(1);
    expect(at100.nacional.partidos.reduce((s, p) => s + p.escanos, 0)).toBe(350);
  });

  it("en 0 % no hay datos; al 35 % hay 50 de 52 (Canarias sin datos); al 50 % y 100 % suman 350", () => {
    const at0 = simulateResumen("congreso", { progressPct: 0 });
    expect(at0.modo).toBe("simulacion");
    expect(at0.nacional.porcEscrutado).toBe(0);
    expect(at0.nacional.partidos).toEqual([]);
    expect(at0.cabecera.circunscripcionesConDatos).toBe(0);
    expect(at0.circunscripciones.every((c) => c.ganador === null && c.lider === null)).toBe(true);

    // Arranque temprano (6 %): algunas pequeñas cuentan, las grandes y Canarias siguen al 0 %
    const atEarly = simulateResumen("congreso", { progressPct: 6 });
    expect(atEarly.cabecera.circunscripcionesConDatos).toBeGreaterThan(0);
    expect(atEarly.cabecera.circunscripcionesConDatos).toBeLessThan(30);

    // Primera hora (35 %): toda la península/Baleares/Ceuta/Melilla con datos, Canarias (35, 38) aún al 0 %
    const at35 = simulateResumen("congreso", { progressPct: 35 });
    expect(at35.cabecera.circunscripcionesConDatos).toBe(50);
    const canarias35 = at35.circunscripciones.filter((c) => c.codigo === "35" || c.codigo === "38");
    expect(canarias35).toHaveLength(2);
    expect(canarias35.every((c) => c.porcEscrutado === 0 && c.lider === null)).toBe(true);

    // Media noche (50 %): las 52 circunscripciones con datos y 350 escaños repartidos
    const at50 = simulateResumen("congreso", { progressPct: 50 });
    expect(at50.cabecera.circunscripcionesConDatos).toBe(52);
    expect(at50.nacional.partidos.reduce((s, p) => s + p.escanos, 0)).toBe(350);

    // Final (100 %): 350 escaños y participación 2023 disponible en cabecera
    const at100 = simulateResumen("congreso", { progressPct: 100 });
    expect(at100.nacional.porcEscrutado).toBe(100);
    expect(at100.cabecera.participacion2023).toBeCloseTo(66.59, 2);
    expect(at100.nacional.partidos.reduce((s, p) => s + p.escanos, 0)).toBe(350);
  });

  it("cubre casos borde: empate en escaños (Badajoz/Cáceres) y circunscripciones de 1 escaño (Ceuta/Melilla)", () => {
    const at100 = simulateResumen("congreso", { progressPct: 100 });
    const badajoz = at100.circunscripciones.find((c) => c.codigo === "06");
    const caceres = at100.circunscripciones.find((c) => c.codigo === "10");
    const ceuta = at100.circunscripciones.find((c) => c.codigo === "51");
    const melilla = at100.circunscripciones.find((c) => c.codigo === "52");

    expect(badajoz?.lider?.empateEnEscanos).toBe(true);
    expect(caceres?.lider?.empateEnEscanos).toBe(true);
    expect(ceuta?.escanosEnJuego).toBe(1);
    expect(ceuta?.lider?.escanos).toBe(1);
    expect(melilla?.escanosEnJuego).toBe(1);
    expect(melilla?.lider?.escanos).toBe(1);
  });

  it("responde en simulateDetalleAmbito para las 52 provincias con actual, anterior (2023) y detalleProvincia", () => {
    const at50 = simulateResumen("congreso", { progressPct: 50 });
    for (const c of at50.circunscripciones) {
      const detalle = simulateDetalleAmbito(c.ambitoId, "congreso", { progressPct: 50 });
      expect(detalle).not.toBeNull();
      expect(detalle?.anterior).not.toBeNull();
      expect(detalle?.detalleProvincia?.escanosEnJuego).toBe(c.escanosEnJuego);
      expect(detalle?.detalleProvincia?.participacion2023).toBeGreaterThan(0);
    }

    // También acepta búsqueda por código INE de 2 cifras (p. ej. ?provincia=28)
    const madridPorCodigo = simulateDetalleAmbito("28", "congreso", { progressPct: 50 });
    expect(madridPorCodigo?.ambito.nombre).toBe("MADRID");
    expect(madridPorCodigo?.detalleProvincia?.escanosEnJuego).toBe(38);

    // Álava mantiene sus 51 municipios y el endpoint de estado funciona
    const estado = simulateEstado({ progressPct: 42 });
    expect(estado.abierto).toBe(true);
    expect(estado.modo).toBe("simulacion");
    expect(estado.porcEscrutado).toBe(42);

    const alava = simulateDetalleAmbito("000000000000000000000082", "congreso", {
      progressPct: 100,
    });
    expect(alava?.municipios).toHaveLength(51);
  });

  it("nunca supera los 350 escaños en ningún punto del escrutinio (0 % -> 100 %)", () => {
    for (let p = 0; p <= 100; p += 1) {
      const resumen = simulateResumen("congreso", { progressPct: p });
      const total = resumen.nacional.partidos.reduce((s, x) => s + x.escanos, 0);
      expect(total).toBeLessThanOrEqual(350);
    }
    for (let p = 45; p <= 100; p += 0.5) {
      const resumen = simulateResumen("congreso", { progressPct: p });
      const total = resumen.nacional.partidos.reduce((s, x) => s + x.escanos, 0);
      expect(total).toBe(350);
    }
  });

  it("los fixtures JSON estáticos de data/samples/dashboard/ coinciden con el simulador", () => {
    const generated = generateAllDashboardFixtures();

    const r0 = loadDashboardResumenFixture("resumen0");
    const r35 = loadDashboardResumenFixture("resumen35");
    const r50 = loadDashboardResumenFixture("resumen50");
    const r100 = loadDashboardResumenFixture("resumen100");

    expect(r0).toEqual(generated["resumen-0.json"]);
    expect(r35).toEqual(generated["resumen-35.json"]);
    expect(r50).toEqual(generated["resumen-50.json"]);
    expect(r100).toEqual(generated["resumen-100.json"]);

    expect(loadDashboardProvinciaFixture("provinciaMadrid50")).toEqual(
      generated["provincia-madrid-50.json"],
    );
    expect(loadDashboardProvinciaFixture("provinciaEmpate100")).toEqual(
      generated["provincia-empate-100.json"],
    );
    expect(loadDashboardProvinciaFixture("provinciaCeuta100")).toEqual(
      generated["provincia-ceuta-100.json"],
    );
    expect(loadDashboardProvinciaFixture("provinciaMelilla100")).toEqual(
      generated["provincia-melilla-100.json"],
    );
    expect(loadDashboardProvinciaFixture("provinciaCanariasSinDatos35")).toEqual(
      generated["provincia-canarias-sin-datos-35.json"],
    );
  });
});
