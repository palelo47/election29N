import { describe, expect, it } from "vitest";
import { loadDashboardResumenFixture } from "@/lib/sources";
import {
  construirDatosMapaProvincias,
  formatearTooltipProvincia,
  hexToRgba,
  ordenarProvinciasTabla,
  TOKENS_MAPA_DEFECTO,
} from "./mapa-utils";

describe("mapa-utils (DS-05)", () => {
  it("convierte hex a rgba con opacidad acotada", () => {
    expect(hexToRgba("#0556a1", 0.6)).toBe("rgba(5, 86, 161, 0.6)");
    expect(hexToRgba("#fff", 1.5)).toBe("rgba(255, 255, 255, 1)");
    expect(hexToRgba("#000000", -0.2)).toBe("rgba(0, 0, 0, 0)");
  });

  it("pinta en neutro las provincias sin datos (0 % y Canarias al 35 %)", () => {
    const r0 = loadDashboardResumenFixture("resumen0");
    const datos0 = construirDatosMapaProvincias(r0.circunscripciones, r0.partidos, "claro");
    expect(datos0).toHaveLength(52);
    expect(datos0.every((d) => d.itemStyle.areaColor === TOKENS_MAPA_DEFECTO.claro.surface2)).toBe(
      true,
    );

    const r35 = loadDashboardResumenFixture("resumen35");
    const datos35 = construirDatosMapaProvincias(r35.circunscripciones, r35.partidos, "oscuro");
    const sinDatos = datos35.filter(
      (d) => d.itemStyle.areaColor === TOKENS_MAPA_DEFECTO.oscuro.surface2,
    );
    const conDatos = datos35.filter((d) => d.itemStyle.areaColor.startsWith("rgba("));
    expect(sinDatos).toHaveLength(2);
    expect(conDatos).toHaveLength(50);
  });

  it("aplica opacidad según los 4 escalones de voto del líder y resalta selección", () => {
    const r100 = loadDashboardResumenFixture("resumen100");
    const madrid = r100.circunscripciones.find((c) => c.codigo === "28")!;
    const datos = construirDatosMapaProvincias(
      r100.circunscripciones,
      r100.partidos,
      "claro",
      TOKENS_MAPA_DEFECTO.claro,
      madrid.ambitoId,
    );
    const itemMadrid = datos.find((d) => d.name === madrid.ambitoId)!;
    expect(itemMadrid.itemStyle.areaColor).toMatch(/^rgba\(\d+, \d+, \d+, 0\.8\)$/);
    expect(itemMadrid.itemStyle.borderColor).toBe(TOKENS_MAPA_DEFECTO.claro.ink);
    expect(itemMadrid.itemStyle.borderWidth).toBe(1.5);
  });

  it("formatea tooltips en español para provincia con datos, empate, uninominal y sin datos", () => {
    const r0 = loadDashboardResumenFixture("resumen0");
    const r100 = loadDashboardResumenFixture("resumen100");

    const sinDatos = r0.circunscripciones[0]!;
    expect(formatearTooltipProvincia(sinDatos, r0.partidos)).toContain("Sin datos todavía");

    const badajoz = r100.circunscripciones.find((c) => c.codigo === "06")!;
    const ttEmpate = formatearTooltipProvincia(badajoz, r100.partidos);
    expect(ttEmpate).toContain("BADAJOZ");
    expect(ttEmpate).toContain("Empate en escaños: desempata por votos");

    const ceuta = r100.circunscripciones.find((c) => c.codigo === "51")!;
    const ttCeuta = formatearTooltipProvincia(ceuta, r100.partidos);
    expect(ttCeuta).toContain("1 de 1 escaño");
    expect(ttCeuta).not.toContain("1 escaños");
  });

  it("ordena las 52 provincias alfabéticamente en español para la tabla accesible", () => {
    const r100 = loadDashboardResumenFixture("resumen100");
    const ordenadas = ordenarProvinciasTabla(r100.circunscripciones);
    expect(ordenadas).toHaveLength(52);
    expect(ordenadas[0]?.nombre.localeCompare(ordenadas[51]!.nombre, "es")).toBeLessThan(0);
  });
});
