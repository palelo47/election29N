import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ORDEN_IDEOLOGICO_29N,
  ordenarIdeologicamente,
  posicionIdeologica,
} from "../partidos/orden";
import { ESCALA_OPACIDAD, contarConDatos, liderProvincia, opacidadPorVoto } from "./types";

describe("orden ideológico del 29N", () => {
  const catalogo = JSON.parse(
    readFileSync(
      new URL("../../../data/samples/29n/getPartidosColorAgrup.json", import.meta.url),
      "utf8",
    ),
  ) as {
    elecciones: Array<{
      eleccion: number;
      convocatoria: Record<string, { partidos: Record<string, { agrupacion: string }> }>;
    }>;
  };
  const agrupaciones2026 = new Set(
    Object.values(
      catalogo.elecciones.find((e) => e.eleccion === 2)!.convocatoria["11-26"]!.partidos,
    ).map((p) => p.agrupacion),
  );

  it("solo usa agrupaciones del catálogo oficial 2026 y sin repetir", () => {
    const ids = ORDEN_IDEOLOGICO_29N.map((p) => p.agrupacion);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of ids) expect(agrupaciones2026.has(a), a).toBe(true);
  });

  it("coloca PSOE a la izquierda de PP y VOX a la derecha de PP", () => {
    expect(posicionIdeologica("1")).toBeLessThan(posicionIdeologica("7"));
    expect(posicionIdeologica("7")).toBeLessThan(posicionIdeologica("6"));
  });

  it("ordena y deja las desconocidas en el centro", () => {
    const orden = ordenarIdeologicamente(["6", "999", "1", "13"], (x) => x);
    expect(orden).toEqual(["13", "1", "999", "6"]);
  });
});

describe("líder de provincia", () => {
  it("gana quien tiene más escaños", () => {
    expect(liderProvincia({ "7": 4, "1": 3 }, { "7": 38.2, "1": 35.1 })).toEqual({
      agrupacion: "7",
      escanos: 4,
      porcentaje: 38.2,
      empateEnEscanos: false,
    });
  });

  it("con empate en escaños desempata por votos y lo marca", () => {
    expect(liderProvincia({ "7": 1, "1": 1 }, { "7": 41.0, "1": 43.5 })).toEqual({
      agrupacion: "1",
      escanos: 1,
      porcentaje: 43.5,
      empateEnEscanos: true,
    });
  });

  it("al principio, sin escaños aún, manda el más votado; sin votos, nadie", () => {
    expect(liderProvincia({}, { "6": 12, "7": 30 })?.agrupacion).toBe("7");
    expect(liderProvincia({}, {})).toBeNull();
  });
});

describe("escala de opacidad", () => {
  it("cubre de 0 a 100 en 4 escalones crecientes", () => {
    expect(ESCALA_OPACIDAD).toHaveLength(4);
    expect(opacidadPorVoto(12)).toBe(0.4);
    expect(opacidadPorVoto(30)).toBe(0.6);
    expect(opacidadPorVoto(45.9)).toBe(0.8);
    expect(opacidadPorVoto(50)).toBe(1);
    expect(opacidadPorVoto(100)).toBe(1);
  });

  it("cuenta las circunscripciones con datos", () => {
    expect(
      contarConDatos([{ porcEscrutado: 0 }, { porcEscrutado: 3.2 }, { porcEscrutado: 100 }]),
    ).toBe(2);
  });
});
