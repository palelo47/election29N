import { describe, expect, it } from "vitest";
import { asignarEscanos, posicionesHemiciclo } from "./hemiciclo";
import { agruparComoHoy, variacionEscanos, type LinajePartido } from "./types";

describe("posicionesHemiciclo", () => {
  it("coloca exactamente 350 escaños en 8 filas, dentro del semicírculo", () => {
    const pos = posicionesHemiciclo(350);
    expect(pos).toHaveLength(350);
    expect(new Set(pos.map((p) => p.fila)).size).toBe(8);
    for (const p of pos) {
      expect(p.y).toBeGreaterThanOrEqual(-1e-9);
      expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it("ordena de izquierda a derecha y las filas exteriores llevan más escaños", () => {
    const pos = posicionesHemiciclo(350);
    for (let i = 1; i < pos.length; i++)
      expect(pos[i]!.angulo).toBeLessThanOrEqual(pos[i - 1]!.angulo);
    const porFila = Array.from({ length: 8 }, (_, f) => pos.filter((p) => p.fila === f).length);
    for (let f = 1; f < 8; f++) expect(porFila[f]).toBeGreaterThanOrEqual(porFila[f - 1]!);
  });

  it("no rompe con totales pequeños ni inválidos", () => {
    expect(posicionesHemiciclo(48)).toHaveLength(48);
    expect(posicionesHemiciclo(1)).toHaveLength(1);
    expect(posicionesHemiciclo(0)).toEqual([]);
  });

  it("asigna los partidos en el orden recibido, en cuñas contiguas", () => {
    const pos = posicionesHemiciclo(350);
    const ids = asignarEscanos(pos, [
      { id: "izq", escanos: 150 },
      { id: "der", escanos: 200 },
    ]);
    expect(ids.filter((x) => x === "izq")).toHaveLength(150);
    expect(ids.slice(0, 150).every((x) => x === "izq")).toBe(true);
    expect(asignarEscanos(pos, [{ id: "a", escanos: 10 }]).filter((x) => x === null)).toHaveLength(
      340,
    );
  });
});

const linaje = (
  partidoId: string,
  tipo: LinajePartido["relacion2026"]["tipo"],
  agr: string[],
  etiqueta: string,
): LinajePartido => ({
  partidoId,
  siglas: partidoId.toUpperCase(),
  nombre: partidoId,
  color: "#888888",
  ordenHemiciclo: 0,
  relacion2026: { tipo, agrupaciones2026: agr, etiquetaCorta: etiqueta },
});

describe("vistas derivadas", () => {
  const linajes = {
    pp: linaje("pp", "continuidad", ["7"], "Hoy: PP"),
    upn: linaje("upn", "alianza", ["67"], "Hoy: UPN-PP"),
    up: linaje("up", "escision_o_reagrup", ["13", "12"], "Hoy: FA + Podemos"),
    ecp: linaje("ecp", "escision_o_reagrup", ["12", "13"], "Hoy: FA + Podemos"),
    cs: linaje("cs", "sin_equivalente", [], "Sin candidatura en 2026"),
  };

  it("agruparComoHoy suma las candidaturas con la misma equivalencia 2026", () => {
    const g = agruparComoHoy(
      [
        { partidoId: "pp", votos: 1, porcentaje: 1, escanos: 89 },
        { partidoId: "up", votos: 1, porcentaje: 1, escanos: 26 },
        { partidoId: "ecp", votos: 1, porcentaje: 1, escanos: 7 },
        { partidoId: "cs", votos: 1, porcentaje: 1, escanos: 10 },
        { partidoId: "upn", votos: 1, porcentaje: 1, escanos: 0 },
      ],
      linajes,
    );
    expect(g).toEqual([
      { clave: "7", etiqueta: "Hoy: PP", escanos: 89, partidos: ["pp"] },
      { clave: "12+13", etiqueta: "Hoy: FA + Podemos", escanos: 33, partidos: ["up", "ecp"] },
      {
        clave: "sin-equivalente",
        etiqueta: "Sin equivalente en 2026",
        escanos: 10,
        partidos: ["cs"],
      },
    ]);
  });

  it("variacionEscanos compara con la convocatoria anterior", () => {
    const antes = [{ partidoId: "pp", votos: 1, porcentaje: 1, escanos: 89 }];
    const ahora = [{ partidoId: "pp", votos: 1, porcentaje: 1, escanos: 137 }];
    expect(variacionEscanos("pp", ahora, antes)).toBe(48);
    expect(variacionEscanos("vox", ahora, antes)).toBeNull();
    expect(variacionEscanos("pp", ahora, null)).toBeNull();
  });
});
