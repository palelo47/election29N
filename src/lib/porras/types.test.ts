import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CIERRE_POR_DEFECTO,
  CLAVES_PORRAS,
  TIPOS_PORRA,
  aPorraPublica,
  escanosIniciales,
  porraAbierta,
  resultadoPorOpcion,
  sumaEscanosPorra,
  type Porra,
} from "./types";

const catalogo = JSON.parse(
  readFileSync(
    new URL("../../../data/samples/29n/getPartidosColorAgrup.json", import.meta.url),
    "utf8",
  ),
) as {
  elecciones: Array<{
    eleccion: number;
    convocatoria: Record<
      string,
      { partidos: Record<string, { agrupacion: string; color: string }> }
    >;
  }>;
};
const partidos2026 = catalogo.elecciones.find((e) => e.eleccion === 2)!.convocatoria["11-26"]!
  .partidos;
const agrupaciones2026 = new Set(Object.values(partidos2026).map((p) => p.agrupacion));

const porra: Porra = {
  id: "3f6c1a52-9a3e-4c1b-8d2e-2b7f0e6a9c11",
  nombre: "Porra de la oficina",
  tipo: "catalunya",
  cierre: CIERRE_POR_DEFECTO,
  cerradaManualmente: false,
  preguntas: [],
  creadaEn: "2026-11-28T10:00:00.000Z",
  actualizadaEn: "2026-11-28T10:00:00.000Z",
};

describe("tipos de porra", () => {
  it("España reparte 350 escaños en los cinco bloques acordados", () => {
    const d = TIPOS_PORRA.espana;
    expect(d.escanosTotales).toBe(350);
    expect(d.opciones.map((o) => o.siglas)).toEqual(["PP", "PSOE", "VOX", "FA", "Regionalistas"]);
  });

  it("Catalunya reparte 48 escaños entre seis fuerzas y «Otros»", () => {
    const d = TIPOS_PORRA.catalunya;
    expect(d.escanosTotales).toBe(48);
    expect(d.opciones.map((o) => o.siglas)).toEqual([
      "PSC",
      "ERC",
      "Junts",
      "PP",
      "VOX",
      "Comuns-FA",
      "Otros",
    ]);
  });

  it.each(Object.values(TIPOS_PORRA))(
    "$nombre: ids únicos, un solo «resto» y agrupaciones del catálogo 2026",
    (d) => {
      const ids = d.opciones.map((o) => o.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => /^[a-z0-9-]+$/.test(id))).toBe(true);
      expect(d.opciones.filter((o) => o.agrupaciones === "resto")).toHaveLength(1);
      for (const o of d.opciones) {
        if (o.agrupaciones !== "resto") {
          for (const a of o.agrupaciones)
            expect(agrupaciones2026.has(a), `${o.siglas}: ${a}`).toBe(true);
        }
        if (o.colorOficial) expect(o.colorOficial).toMatch(/^#[0-9a-f]{6}$/i);
      }
    },
  );
});

describe("utilidades", () => {
  it("escanosIniciales pone todas las opciones a 0", () => {
    const e = escanosIniciales("espana");
    expect(Object.keys(e)).toEqual(["pp", "psoe", "vox", "fa", "regionalistas"]);
    expect(sumaEscanosPorra("espana", e)).toBe(0);
  });

  it("sumaEscanosPorra ignora claves que no son opciones", () => {
    expect(sumaEscanosPorra("catalunya", { psc: 16, erc: 13, intruso: 99 })).toBe(29);
  });

  it("porraAbierta usa el cierre y el cierre manual", () => {
    expect(porraAbierta(porra, new Date("2026-11-29T18:59:59Z"))).toBe(true);
    expect(porraAbierta(porra, new Date("2026-11-29T19:00:00Z"))).toBe(false);
    expect(
      porraAbierta({ ...porra, cerradaManualmente: true }, new Date("2026-11-28T12:00:00Z")),
    ).toBe(false);
  });

  it("aPorraPublica no expone nada más que lo necesario para el formulario", () => {
    const pub = aPorraPublica(porra, new Date("2026-11-29T12:00:00Z"));
    expect(Object.keys(pub).sort()).toEqual(
      [
        "aceptaParticipaciones",
        "ambito",
        "cierre",
        "escanosTotales",
        "id",
        "nombre",
        "opciones",
        "preguntas",
        "tipo",
      ].sort(),
    );
    expect(pub.aceptaParticipaciones).toBe(true);
    expect(Object.keys(pub.opciones[0]!).sort()).toEqual([
      "colorOficial",
      "id",
      "nombre",
      "siglas",
    ]);
  });

  it("resultadoPorOpcion suma agrupaciones y manda el resto a la opción «resto»", () => {
    // Agrupaciones 2026: 1 PSOE/PSC, 7 PP, 67 UPN-PP, 6 VOX, 13 FA, 43 ERC, 42 Junts, 70 PNV.
    const real = {
      "1": 120,
      "7": 135,
      "67": 1,
      "6": 40,
      "13": 20,
      "43": 12,
      "42": 7,
      "70": 5,
      "109": 10,
    };
    const r = resultadoPorOpcion("espana", real);
    expect(r).toEqual({ pp: 136, psoe: 120, vox: 40, fa: 20, regionalistas: 34 });
    expect(Object.values(r).reduce((s, n) => s + n, 0)).toBe(350);
  });
});

describe("claves de Redis", () => {
  it("siguen el prefijo porras: y el formato rl:<hash>:<acción>", () => {
    expect(CLAVES_PORRAS.porra(porra.id)).toBe(`porras:porra:${porra.id}`);
    expect(CLAVES_PORRAS.participaciones(porra.id)).toBe(
      `porras:porra:${porra.id}:participaciones`,
    );
    expect(CLAVES_PORRAS.codigoAdmin).toBe("porras:admin:code");
    expect(CLAVES_PORRAS.rateLimit("abc", "porras-participar")).toBe("rl:abc:porras-participar");
  });
});
