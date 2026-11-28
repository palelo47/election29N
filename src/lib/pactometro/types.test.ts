import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EQUIVALENCIA_2023, PACTOS_PREDEFINIDOS, SIGLAS_URL } from "./types";

const muestra = (f: string) =>
  JSON.parse(readFileSync(new URL(`../../../data/samples/29n/${f}`, import.meta.url), "utf8"));
const catalogo = muestra("getPartidosColorAgrup.json") as {
  elecciones: Array<{
    eleccion: number;
    convocatoria: Record<string, { partidos: Record<string, { agrupacion: string }> }>;
  }>;
};
const congreso = catalogo.elecciones.find((e) => e.eleccion === 2)!.convocatoria;
const agr = (conv: string) =>
  new Set(Object.values(congreso[conv]!.partidos).map((p) => p.agrupacion));
const agr2026 = agr("11-26");
const agr2023 = agr("07-23");

// Escaños definitivos de 2023 por agrupación 07-23, desde la muestra de la API oficial.
const codigoAAgr2023 = Object.fromEntries(
  Object.entries(congreso["07-23"]!.partidos).map(([codigo, p]) => [codigo, p.agrupacion]),
);
const home = muestra("getHome-congreso.json") as {
  escrutinioAnt: { partidos: { codigo: string; cargos: { def: number } }[] }[];
};
const escanos2023en2026: Record<string, number> = {};
for (const p of home.escrutinioAnt[0]!.partidos) {
  if (p.cargos.def <= 0) continue;
  const clave = EQUIVALENCIA_2023[codigoAAgr2023[p.codigo] ?? p.codigo];
  if (clave) escanos2023en2026[clave] = (escanos2023en2026[clave] ?? 0) + p.cargos.def;
}
const suma = (ids: readonly string[]) => ids.reduce((s, a) => s + (escanos2023en2026[a] ?? 0), 0);

describe("contrato del pactómetro", () => {
  it("las siglas de URL son únicas, sin espacios y de agrupaciones del 29N", () => {
    const siglas = Object.values(SIGLAS_URL);
    expect(new Set(siglas).size).toBe(siglas.length);
    for (const [a, s] of Object.entries(SIGLAS_URL)) {
      expect(agr2026.has(a), a).toBe(true);
      expect(s).toMatch(/^[A-Z]+$/);
    }
  });

  it("la equivalencia 2023 → 2026 cubre los 350 escaños de 2023", () => {
    for (const [a23, a26] of Object.entries(EQUIVALENCIA_2023)) {
      expect(agr2023.has(a23), a23).toBe(true);
      expect(agr2026.has(a26), a26).toBe(true);
    }
    expect(Object.values(escanos2023en2026).reduce((s, n) => s + n, 0)).toBe(350);
  });

  it("los pactos usan agrupaciones conocidas y reproducen las votaciones de 2023", () => {
    for (const p of PACTOS_PREDEFINIDOS)
      for (const a of [...p.si, ...(p.no ?? [])]) expect(SIGLAS_URL[a], a).toBeDefined();
    const pacto = (id: string) => PACTOS_PREDEFINIDOS.find((p) => p.id === id)!;
    // Investidura de noviembre de 2023: 179 síes. Investidura fallida de septiembre: 172.
    expect(suma(pacto("investidura-2023").si)).toBe(179);
    expect(suma(pacto("pp-vox-upn-cc").si)).toBe(172);
    expect(suma(pacto("pp-vox").si)).toBe(170);
  });
});
