import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { LinajePartido, ResultadoConvocatoria } from "@/lib/historico/types";
import { ID_RESTO, filasTablaEvolucion, seriesEvolucion } from "./evolucion-utils";

const leer = <T>(f: string) =>
  JSON.parse(
    readFileSync(new URL(`../../../data/static/historico/${f}`, import.meta.url), "utf8"),
  ) as T;
const linajes = leer<{ partidos: Record<string, LinajePartido> }>("linajes.json").partidos;
const n2019 = leer<ResultadoConvocatoria>("11-19.json");
const n2023 = leer<ResultadoConvocatoria>("07-23.json");

describe("series de la evolución", () => {
  const series = seriesEvolucion(n2019, linajes, "claro");

  it("10N 2019: 4 partidos con más escaños + Resto, como mucho 5 líneas", () => {
    expect(series.map((s) => s.siglas.toUpperCase()).slice(0, 2)).toEqual(["PSOE", "PP"]);
    expect(series).toHaveLength(5);
    expect(series.at(-1)!.id).toBe(ID_RESTO);
  });

  it("ningún corte pasa de 350 escaños; al 100 % están todos y coinciden con el oficial", () => {
    const filas = filasTablaEvolucion(series);
    for (const f of filas) {
      expect(f.escanos.reduce((a, b) => a + b, 0) + f.porAsignar).toBe(350);
    }
    expect(filas[0]!.porAsignar).toBeGreaterThan(0);
    expect(filas.at(-1)!.porAsignar).toBe(0);
    const oficial = Object.fromEntries(n2019.partidos.map((p) => [p.partidoId, p.escanos]));
    for (const s of series.filter((x) => x.id !== ID_RESTO)) expect(s.final).toBe(oficial[s.id]);
  });

  it("el eje x va de menos a más escrutado y termina en 100 %", () => {
    const xs = series[0]!.puntos.map(([x]) => x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    expect(xs.at(-1)).toBe(100);
  });

  it("la tabla tiene una fila por corte y una columna por serie", () => {
    const filas = filasTablaEvolucion(series);
    expect(filas).toHaveLength(series[0]!.puntos.length);
    expect(filas[0]!.escanos).toHaveLength(series.length);
  });

  it("23J 2023 (HI-08): serie reconstruida que acaba en el resultado oficial", () => {
    expect(n2023.evolucion.origen).toBe("reconstruida_municipal");
    const ultimo = n2023.evolucion.puntos.at(-1)!;
    expect(ultimo.porcEscrutado).toBe(100);
    for (const p of n2023.partidos) expect(ultimo.escanos[p.partidoId] ?? 0).toBe(p.escanos);
  });

  it("sin serie no hay líneas", () => {
    const sinSerie: ResultadoConvocatoria = {
      ...n2023,
      evolucion: { origen: "no_disponible", notaMetodologica: "", puntos: [] },
    };
    expect(seriesEvolucion(sinSerie, linajes, "oscuro")).toEqual([]);
  });
});
