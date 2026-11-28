import { describe, expect, it } from "vitest";
import {
  formatDelta,
  formatHora,
  formatNombreAmbito,
  formatNumero,
  formatPorcentaje,
} from "./format";

describe("formato", () => {
  it("números con separador de miles", () => {
    expect(formatNumero(24952447)).toBe("24.952.447");
    expect(formatNumero(1234)).toBe("1.234");
    expect(formatNumero(-1234)).toBe("-1.234");
    expect(formatNumero(350)).toBe("350");
  });

  it("porcentajes con un decimal y espacio fino", () => {
    expect(formatPorcentaje(45.27)).toBe("45,3 %");
    expect(formatPorcentaje(100)).toBe("100,0 %");
  });

  it("deltas con signo", () => {
    expect(formatDelta(3)).toBe("+3");
    expect(formatDelta(-2)).toBe("−2");
    expect(formatDelta(0)).toBe("=");
    expect(formatDelta(1.25, { pct: true })).toBe("+1,3 p.");
  });

  it("hora peninsular (invierno, UTC+1)", () => {
    expect(formatHora("2026-11-29T20:34:05Z")).toBe("21:34:05");
  });
});

describe("formatNombreAmbito", () => {
  it("escribe los nombres oficiales en mayúsculas como en las maquetas", () => {
    expect(formatNombreAmbito("TOLEDO")).toBe("Toledo");
    expect(formatNombreAmbito("SANTA CRUZ DE TENERIFE")).toBe("Santa Cruz de Tenerife");
    expect(formatNombreAmbito("LAS PALMAS")).toBe("Las Palmas");
    expect(formatNombreAmbito("LA RIOJA")).toBe("La Rioja");
    expect(formatNombreAmbito("ARABA/ÁLAVA")).toBe("Araba/Álava");
    expect(formatNombreAmbito("VALÈNCIA/VALENCIA")).toBe("València/Valencia");
    expect(formatNombreAmbito("A CORUÑA")).toBe("A Coruña");
    expect(formatNombreAmbito("ILLES BALEARS")).toBe("Illes Balears");
  });
});
