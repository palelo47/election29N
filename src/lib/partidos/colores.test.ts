import { describe, expect, it } from "vitest";
import {
  COLOR_OTROS,
  SUPERFICIES,
  colorGrafico,
  colorPartido,
  colorTextoSobre,
  contraste,
  normalizarHex,
} from "./colores";

describe("colores de partido", () => {
  it("calcula el contraste WCAG", () => {
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contraste("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });

  it("normaliza formatos hex", () => {
    expect(normalizarHex("1EC118")).toBe("#1ec118");
    expect(normalizarHex("#abc")).toBe("#aabbcc");
    expect(() => normalizarHex("rojo")).toThrow();
  });

  it("deja igual un color que ya contrasta (PP sobre blanco)", () => {
    expect(colorGrafico("#0556a1", SUPERFICIES.claro)).toBe("#0556a1");
  });

  it("oscurece lo justo un color claro en tema claro (VOX)", () => {
    const c = colorGrafico("#1EC118", SUPERFICIES.claro);
    expect(c).not.toBe("#1ec118");
    expect(contraste(c, SUPERFICIES.claro)).toBeGreaterThanOrEqual(3);
    // Un paso menos de mezcla no llegaría: el ajuste es mínimo.
    expect(contraste(c, SUPERFICIES.claro)).toBeLessThan(3.6);
  });

  it("aclara un color oscuro en tema oscuro (PP)", () => {
    const c = colorPartido("7", "#0556a1", "oscuro");
    expect(contraste(c, SUPERFICIES.oscuro)).toBeGreaterThanOrEqual(3);
  });

  it("todos los colores del catálogo 2026 cumplen 3:1 en ambos temas", async () => {
    const { readFileSync } = await import("node:fs");
    const catalogo = JSON.parse(
      readFileSync(
        new URL("../../../data/samples/29n/getPartidosColorAgrup.json", import.meta.url),
        "utf8",
      ),
    ) as {
      elecciones: Array<{
        convocatoria: Record<
          string,
          { partidos: Record<string, { agrupacion: string; color: string }> }
        >;
      }>;
    };
    for (const e of catalogo.elecciones) {
      for (const p of Object.values(e.convocatoria["11-26"]?.partidos ?? {})) {
        for (const tema of ["claro", "oscuro"] as const) {
          const c = colorPartido(p.agrupacion, p.color, tema);
          expect(contraste(c, SUPERFICIES[tema])).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("usa el color de 'Otros' si falta o no es válido", () => {
    expect(colorPartido("x", null, "claro")).toBe(colorGrafico(COLOR_OTROS, SUPERFICIES.claro));
    expect(colorPartido("x", "nope", "claro")).toBe(colorGrafico(COLOR_OTROS, SUPERFICIES.claro));
  });

  it("elige texto blanco o negro según el relleno", () => {
    expect(colorTextoSobre("#0556a1")).toBe("#ffffff");
    expect(colorTextoSobre("#E8C900")).toBe("#0b0b0b");
  });
});
