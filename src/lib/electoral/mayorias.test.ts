import { describe, expect, it } from "vitest";
import {
  MAYORIA_ABSOLUTA_CONGRESO,
  coalicionesMinimas,
  evaluarBloque,
  mayoriaAbsoluta,
  sumaEscanos,
} from "./mayorias";

// Congreso salido de las generales de 2023 (por siglas).
const C2023 = {
  PP: 137,
  PSOE: 121,
  VOX: 33,
  SUMAR: 31,
  ERC: 7,
  JUNTS: 7,
  BILDU: 6,
  PNV: 5,
  BNG: 1,
  CC: 1,
  UPN: 1,
};

describe("mayorías", () => {
  it("la mayoría absoluta del Congreso es 176", () => {
    expect(MAYORIA_ABSOLUTA_CONGRESO).toBe(176);
    expect(mayoriaAbsoluta(350)).toBe(176);
    expect(mayoriaAbsoluta(351)).toBe(176);
    expect(mayoriaAbsoluta(208)).toBe(105);
  });

  it("suma escaños ignorando claves ausentes y repetidas", () => {
    expect(sumaEscanos(C2023, ["PP", "VOX", "PP", "NADIE"])).toBe(170);
  });

  it("evalúa bloques frente a la mayoría absoluta", () => {
    expect(evaluarBloque(C2023, ["PP", "VOX", "UPN", "CC"])).toEqual({
      escanos: 172,
      mayoria: 176,
      tieneMayoriaAbsoluta: false,
      faltan: 4,
      sobran: 0,
    });
    const investidura = evaluarBloque(C2023, [
      "PSOE",
      "SUMAR",
      "ERC",
      "JUNTS",
      "BILDU",
      "PNV",
      "BNG",
      "CC",
    ]);
    expect(investidura.escanos).toBe(179);
    expect(investidura.tieneMayoriaAbsoluta).toBe(true);
    expect(investidura.sobran).toBe(3);
  });

  it("encuentra coaliciones mínimas de dos partidos", () => {
    const dos = coalicionesMinimas(C2023, { maxPartidos: 2 });
    expect(dos).toEqual([{ ids: ["PP", "PSOE"], escanos: 258 }]);
  });

  it("todas las coaliciones devueltas son mínimas y alcanzan la mayoría", () => {
    const todas = coalicionesMinimas(C2023, { maxPartidos: 4 });
    expect(todas.length).toBeGreaterThan(1);
    for (const c of todas) {
      expect(c.escanos).toBeGreaterThanOrEqual(176);
      for (const id of c.ids) {
        expect(c.escanos - C2023[id as keyof typeof C2023]).toBeLessThan(176);
      }
    }
    // PP + VOX + JUNTS (177) sí es mayoría con 3 partidos.
    expect(todas).toContainEqual({ ids: ["PP", "VOX", "JUNTS"], escanos: 177 });
  });
});
