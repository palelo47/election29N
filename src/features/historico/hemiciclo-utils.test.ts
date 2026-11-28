import { describe, expect, it } from "vitest";
import {
  getConvocatoriaHistorica,
  getIndiceHistorico,
  getLinajesHistoricos,
} from "@/lib/historico/loader";
import { contraste, SUPERFICIES } from "@/lib/partidos/colores";
import {
  construirGruposComoHoy,
  construirGruposEntonces,
  resumenReagrupacionTexto,
} from "./hemiciclo-utils";

describe("hemiciclo-utils (HI-05)", () => {
  const indice = getIndiceHistorico();
  const { partidos: linajes } = getLinajesHistoricos();

  it("construye exactamente 350 escaños en orden parlamentario en todas las convocatorias (entonces y hoy)", () => {
    for (const meta of indice.convocatorias) {
      const conv = getConvocatoriaHistorica(meta.id)!;

      for (const tema of ["claro", "oscuro"] as const) {
        const entonces = construirGruposEntonces(conv, linajes, tema);
        expect(entonces.reduce((s, g) => s + g.escanos, 0)).toBe(350);

        // Orden izquierda -> derecha respetado
        for (let i = 1; i < entonces.length; i++) {
          expect(entonces[i]!.ordenHemiciclo).toBeGreaterThanOrEqual(
            entonces[i - 1]!.ordenHemiciclo,
          );
        }

        // Contraste >= 3:1 en ambos temas
        for (const g of entonces) {
          expect(contraste(g.color, SUPERFICIES[tema])).toBeGreaterThanOrEqual(3);
        }

        const hoy = construirGruposComoHoy(conv, linajes, tema);
        expect(hoy.reduce((s, g) => s + g.escanos, 0)).toBe(350);
        for (const g of hoy) {
          expect(contraste(g.color, SUPERFICIES[tema])).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("refleja los rebrandings, alianzas y partidos extintos en 2023, 2019N y 2011", () => {
    const c23 = getConvocatoriaHistorica("07-23")!;
    const hoy23 = construirGruposComoHoy(c23, linajes, "claro");
    expect(hoy23.find((g) => g.siglas.includes("FA + Podemos + Compromís"))?.escanos).toBe(31);
    expect(resumenReagrupacionTexto(c23, linajes)).toContain("SUMAR");

    const c19n = getConvocatoriaHistorica("11-19")!;
    const hoy19n = construirGruposComoHoy(c19n, linajes, "oscuro");
    const sinEq19n = hoy19n.find((g) => g.id === "sin-equivalente");
    expect(sinEq19n?.escanos).toBe(13); // Cs (10) + CUP-PR (2) + PRC (1)
    expect(sinEq19n?.constituyentes.map((c) => c.partidoId)).toEqual(["cs", "cup", "prc"]);
    expect(resumenReagrupacionTexto(c19n, linajes)).toContain("Cs");

    const c11 = getConvocatoriaHistorica("11-11")!;
    const hoy11 = construirGruposComoHoy(c11, linajes, "claro");
    expect(hoy11.find((g) => g.siglas === "Junts")?.escanos).toBe(16); // CiU -> Junts
    expect(hoy11.find((g) => g.siglas === "EH Bildu")?.escanos).toBe(7); // Amaiur -> EH Bildu
    expect(hoy11.find((g) => g.id === "sin-equivalente")?.escanos).toBe(6); // UPyD (5) + FAC (1)
  });
});
