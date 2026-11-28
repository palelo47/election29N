import { describe, expect, it } from "vitest";
import { simulateResumen } from "@/lib/sources/simulator";
import {
  claveIdeologica,
  escanosAsignados,
  gruposHemiciclo,
  partidosCabecera,
} from "./portada-utils";

describe("cabecera de la portada", () => {
  it("en simulación traduce las agrupaciones de 2023 para ordenar", () => {
    expect(claveIdeologica("5", "simulacion")).toBe("7"); // PP
    expect(claveIdeologica("10", "simulacion")).toBe("13"); // SUMAR → FA
    expect(claveIdeologica("5", "directo")).toBe("5");
  });

  it("al final de la simulación: 350 escaños, de izquierda a derecha y con color por tema", () => {
    const r = simulateResumen("congreso", { progressPct: 100 });
    const partidos = partidosCabecera(r, "claro");
    expect(escanosAsignados(partidos)).toBe(350);
    const siglas = partidos.map((p) => p.siglas.toUpperCase());
    const pos = (s: string) => siglas.findIndex((x) => x.includes(s));
    expect(pos("PSOE")).toBeLessThan(pos("PP"));
    expect(pos("PP")).toBeLessThan(pos("VOX"));
    for (const p of partidos) expect(p.color).toMatch(/^#[0-9a-f]{6}$/);
    expect(gruposHemiciclo(partidos).map((g) => g.id)).toEqual(partidos.map((p) => p.agrupacion));
  });

  it("al principio de la noche quedan escaños por asignar", () => {
    const r = simulateResumen("congreso", { progressPct: 1 });
    expect(escanosAsignados(partidosCabecera(r, "oscuro"))).toBeLessThan(350);
  });
});
