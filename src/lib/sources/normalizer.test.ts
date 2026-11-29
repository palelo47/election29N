import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildCatalogoPartidos,
  normalizeDetalleAmbito,
  normalizeEscrutinio,
  normalizeResumen,
  rawPartidosColorAgrupSchema,
  rawScopeDataResponseSchema,
  rawWebConfigSchema,
} from "@/lib/sources";

function loadSample(filename: string): unknown {
  return JSON.parse(
    readFileSync(path.join(process.cwd(), "data", "samples", "29n", filename), "utf8"),
  ) as unknown;
}

describe("schemas + normalizer con fixtures reales de la API 29N", () => {
  const rawPartidos = rawPartidosColorAgrupSchema.parse(loadSample("getPartidosColorAgrup.json"));
  const rawProvincias = rawScopeDataResponseSchema.parse(
    loadSample("getScopeData-espana-noche-provincias.json"),
  );
  const rawAlava = rawScopeDataResponseSchema.parse(
    loadSample("getScopeData-alava-noche-municipios.json"),
  );
  const catalogo2026 = buildCatalogoPartidos(rawPartidos, "congreso", "11-26");
  const catalogo2023 = buildCatalogoPartidos(rawPartidos, "congreso", "07-23");

  it("valida web-getConfig.json", () => {
    const cfg = rawWebConfigSchema.parse(loadSample("web-getConfig.json"));
    expect(cfg.isOpen).toBe(false);
    expect(cfg.polling.interval_MS).toBe(30_000);
    expect(cfg.source).toBe("pro");
  });

  it("agrupa marcas territoriales bajo su agrupación canónica", () => {
    // En 2023: 64 (PSdeG-PSOE) y 47 (PSC) pertenecen a agrupación "2" (PSOE)
    expect(catalogo2023.porCodigo["64"]?.agrupacion).toBe("2");
    expect(catalogo2023.porCodigo["47"]?.agrupacion).toBe("2");
    expect(catalogo2023.porAgrupacion["2"]?.siglas).toBe("PSOE");

    // En 2023: 66 (SUMAR GALICIA) y 51 (SUMAR - ECP) pertenecen a agrupación "10" (SUMAR)
    expect(catalogo2023.porCodigo["66"]?.agrupacion).toBe("10");
    expect(catalogo2023.porAgrupacion["10"]?.siglas).toBe("SUMAR");
  });

  it("29N: Compromís suma a Frente Amplio y UPN-PP al PP, sin cambiar sus siglas de agrupación", () => {
    const cat = buildCatalogoPartidos(rawPartidos, "congreso", "11-26");
    expect(cat.porCodigo["77"]?.agrupacion).toBe("13");
    expect(cat.porCodigo["67"]?.agrupacion).toBe("7");
    expect(cat.porAgrupacion["13"]?.siglas).toBe("FA");
    expect(cat.porAgrupacion["7"]?.siglas).toBe("PP");
    expect(cat.porAgrupacion["77"]).toBeUndefined();
    expect(cat.porAgrupacion["67"]).toBeUndefined();

    const res = normalizeEscrutinio(
      {
        partidos: [
          {
            codigo: "13",
            cargos: { pro: 10, def: 10 },
            votos: { pro: 1000, def: 1000 },
            porcentaje: { pro: 4, def: 4 },
          },
          {
            codigo: "77",
            cargos: { pro: 3, def: 3 },
            votos: { pro: 300, def: 300 },
            porcentaje: { pro: 1.2, def: 1.2 },
          },
          {
            codigo: "7",
            cargos: { pro: 120, def: 120 },
            votos: { pro: 9000, def: 9000 },
            porcentaje: { pro: 30, def: 30 },
          },
          {
            codigo: "67",
            cargos: { pro: 2, def: 2 },
            votos: { pro: 200, def: 200 },
            porcentaje: { pro: 0.5, def: 0.5 },
          },
        ],
      },
      cat,
      {
        eleccion: "congreso",
        convocatoria: "11-26",
        ambitoId: "x",
        actualizadoEn: "2026-11-29T21:30:00.000Z",
      },
    );
    const escanos = Object.fromEntries(res.partidos.map((p) => [p.agrupacion, p.escanos]));
    expect(escanos).toEqual({ "13": 13, "7": 122 });

    // 2023 no cambia
    const cat23 = buildCatalogoPartidos(rawPartidos, "congreso", "07-23");
    expect(
      Object.values(cat23.porCodigo).some((p) => p.agrupacion === "13" && p.codigo === "77"),
    ).toBe(false);
  });

  it("normaliza el escrutinio definitivo 2023 sin duplicar partidoResto (350 escaños exactos)", () => {
    const rawAnt = rawProvincias.scope.escrutinioAnt?.[0];
    expect(rawAnt).toBeDefined();

    const resultado = normalizeEscrutinio(rawAnt!, catalogo2023, {
      eleccion: "congreso",
      convocatoria: "07-23",
      ambitoId: rawProvincias.scope.id.scopeId,
      source: "def",
    });

    const totalEscanos = resultado.partidos.reduce((sum, p) => sum + p.escanos, 0);
    expect(totalEscanos).toBe(350);

    // Verificar que partidoResto (codigo "9998") nunca entra
    expect(resultado.partidos.some((p) => p.codigo === "9998")).toBe(false);

    const escanosPorSigla = Object.fromEntries(
      resultado.partidos
        .filter((p) => p.escanos > 0)
        .map((p) => [catalogo2023.porAgrupacion[p.agrupacion]?.siglas ?? p.agrupacion, p.escanos]),
    );

    expect(escanosPorSigla).toMatchObject({
      PP: 137,
      PSOE: 121,
      VOX: 33,
      SUMAR: 31,
      ERC: 7,
      Junts: 7,
      "EH Bildu": 6,
      "EAJ-PNV": 5,
    });
  });

  it("maneja escrutinio actual al 0 % y circunscripciones sin datos todavía", () => {
    const resumen = normalizeResumen(rawProvincias, catalogo2026, catalogo2023, {
      eleccion: "congreso",
      source: "pro",
    });

    expect(resumen.stale).toBe(false);
    expect(resumen.nacional.porcEscrutado).toBe(0);
    expect(resumen.nacional.partidos.length).toBeGreaterThan(0);
    expect(resumen.nacional.partidos.every((p) => p.votos === 0 && p.escanos === 0)).toBe(true);
    expect(resumen.circunscripciones).toHaveLength(52);
    expect(resumen.circunscripciones.every((c) => c.ganador === null)).toBe(true);
    expect(resumen.circunscripciones.every((c) => Object.keys(c.escanos).length === 0)).toBe(true);
    expect(resumen.anterior?.partidos.reduce((s, p) => s + p.escanos, 0)).toBe(350);
  });

  it("normaliza el detalle provincial de Álava con sus 51 municipios", () => {
    const detalle = normalizeDetalleAmbito(rawAlava, catalogo2026, catalogo2023, {
      eleccion: "congreso",
      source: "pro",
    });

    expect(detalle.ambito.id).toBe("000000000000000000000082");
    expect(detalle.municipios).toHaveLength(51);
    expect(detalle.anterior).not.toBeNull();
    expect(detalle.anterior?.partidos.reduce((s, p) => s + p.escanos, 0)).toBe(4);
  });

  it("rechaza formatos inesperados con Zod", () => {
    const invalid = rawScopeDataResponseSchema.safeParse({ unexpected: true });
    expect(invalid.success).toBe(false);
  });
});
