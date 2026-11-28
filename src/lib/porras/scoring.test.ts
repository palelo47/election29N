import { describe, expect, it } from "vitest";
import { BLOQUE_DERECHA, calcularClasificacion } from "./scoring";
import type { Participacion } from "./types";

let n = 0;
function part(
  nombre: string,
  escanos: Record<string, number>,
  creadaEn = `2026-11-29T1${n % 10}:00:00.000Z`,
): Participacion {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    porraId: "p",
    nombre,
    nota: "",
    escanos,
    respuestas: {},
    creadaEn,
  };
}

// Ejemplo de la especificación (docs/architecture/data-model.md).
const REAL_ES = { pp: 130, psoe: 110, vox: 50, fa: 25, regionalistas: 35 };
const A = part("A", { pp: 140, psoe: 100, vox: 45, fa: 30, regionalistas: 35 });
const B = part("B", { pp: 120, psoe: 120, vox: 60, fa: 20, regionalistas: 30 });
const C = part("C", { pp: 150, psoe: 95, vox: 40, fa: 30, regionalistas: 35 });

describe("calcularClasificacion", () => {
  it("reproduce el ejemplo de la especificación (B, A, C)", () => {
    const c = calcularClasificacion("espana", [A, B, C], REAL_ES);
    expect(c.derechaReal).toBe(180);
    expect(c.filas.map((f) => f.nombre)).toEqual(["B", "A", "C"]);
    const [b, a, cc] = c.filas;
    expect(a!.errorBloque).toBeCloseTo(5 / 180, 6);
    expect(a!.errorPartidos).toBeCloseTo(Math.sqrt(50), 6);
    expect(a!.nBloque).toBeCloseTo(0.5, 6);
    expect(a!.errorTotal).toBeCloseTo(0.5387, 4);
    expect(b!.errorBloque).toBe(0);
    expect(b!.errorTotal).toBeCloseTo(0.3416, 4);
    expect(b!.puntos).toBe(65.8);
    expect(cc!.errorTotal).toBeCloseTo(1, 9);
    expect(cc!.puntos).toBe(0);
    expect(c.filas.map((f) => f.puesto)).toEqual([1, 2, 3]);
    expect(a!.porOpcion.pp).toEqual({ predicho: 140, real: 130, diferencia: 10 });
  });

  it("en Catalunya la derecha incluye Junts", () => {
    expect(BLOQUE_DERECHA.catalunya).toEqual(["pp", "vox", "junts"]);
    const real = { psc: 18, erc: 9, junts: 6, pp: 6, vox: 5, comuns: 3, otros: 1 };
    const x = part("X", { psc: 17, erc: 10, junts: 7, pp: 6, vox: 5, comuns: 3, otros: 0 });
    const y = part("Y", { psc: 18, erc: 9, junts: 4, pp: 6, vox: 5, comuns: 4, otros: 2 });
    const c = calcularClasificacion("catalunya", [x, y], real);
    expect(c.derechaReal).toBe(17);
    expect(c.filas.find((f) => f.nombre === "X")!.derechaPredicha).toBe(18);
    expect(c.filas.find((f) => f.nombre === "Y")!.errorBloqueEscanos).toBe(2);
  });

  it("si todos aciertan un apartado, esa parte vale 0", () => {
    const real = { pp: 100, psoe: 100, vox: 50, fa: 50, regionalistas: 50 };
    const x = part("X", { pp: 110, psoe: 90, vox: 40, fa: 60, regionalistas: 50 });
    const y = part("Y", { pp: 90, psoe: 110, vox: 60, fa: 40, regionalistas: 50 });
    const c = calcularClasificacion("espana", [x, y], real);
    for (const f of c.filas) expect(f.nBloque).toBe(0);
    const perfecto = calcularClasificacion("espana", [part("P", real)], real);
    expect(perfecto.filas[0]!.errorTotal).toBe(0);
    expect(perfecto.filas[0]!.puntos).toBe(100);
  });

  it("con la derecha real a 0 usa los escaños y no da %", () => {
    const real = { pp: 0, psoe: 0, vox: 0, fa: 0, regionalistas: 0 };
    const x = part("X", { pp: 150, psoe: 100, vox: 40, fa: 30, regionalistas: 30 });
    const y = part("Y", { pp: 140, psoe: 110, vox: 40, fa: 30, regionalistas: 30 });
    const c = calcularClasificacion("espana", [x, y], real);
    expect(c.filas.every((f) => f.errorBloque === null)).toBe(true);
    expect(c.filas[0]!.nombre).toBe("Y");
    expect(c.filas[1]!.nBloque).toBe(1);
  });

  it("con un solo participante que falla, sus partes valen 1", () => {
    const c = calcularClasificacion("espana", [A], REAL_ES);
    expect(c.filas[0]!.nBloque).toBe(1);
    expect(c.filas[0]!.nPartidos).toBe(1);
    expect(c.filas[0]!.puesto).toBe(1);
  });

  it("desempata por error de partidos, luego de bloque, luego por quién participó antes", () => {
    const real = { pp: 100, psoe: 100, vox: 50, fa: 50, regionalistas: 50 };
    // Mismo total y mismo RMSE; el que entró antes queda por delante.
    const tarde = part(
      "Tarde",
      { pp: 110, psoe: 90, vox: 50, fa: 50, regionalistas: 50 },
      "2026-11-29T18:00:00.000Z",
    );
    const pronto = part(
      "Pronto",
      { pp: 90, psoe: 110, vox: 50, fa: 50, regionalistas: 50 },
      "2026-11-29T10:00:00.000Z",
    );
    const c = calcularClasificacion("espana", [tarde, pronto], real);
    expect(c.filas.map((f) => f.nombre)).toEqual(["Pronto", "Tarde"]);
    expect(c.filas.map((f) => f.puesto)).toEqual([1, 2]);
  });

  it("los empates totales (misma hora incluida) comparten puesto", () => {
    const hora = "2026-11-29T12:00:00.000Z";
    const x = part("X", A.escanos, hora);
    const y = part("Y", A.escanos, hora);
    const c = calcularClasificacion("espana", [x, y, C], REAL_ES);
    expect(c.filas.map((f) => f.puesto)).toEqual([1, 1, 3]);
  });

  it("sin participaciones devuelve una clasificación vacía", () => {
    const c = calcularClasificacion("espana", [], REAL_ES);
    expect(c.filas).toEqual([]);
    expect(c.resultado).toEqual(REAL_ES);
  });

  it("las opciones que faltan cuentan como 0", () => {
    const c = calcularClasificacion("espana", [part("X", { pp: 350 })], { pp: 350 });
    expect(c.filas[0]!.errorTotal).toBe(0);
    expect(c.resultado.regionalistas).toBe(0);
  });
});
