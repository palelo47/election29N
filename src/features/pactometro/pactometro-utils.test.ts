import { describe, expect, it } from "vitest";
import {
  aplicarPactoPredefinido,
  evaluarPactometro,
  PACTOS_PREDEFINIDOS,
  PARTIDOS_2023_OFICIAL,
  PARTIDOS_BISAGRA,
  PARTIDOS_EMPATE_175,
} from "@/lib/pactometro";
import {
  agruparPartidosPorVoto,
  construirPorcionesMedidor,
  construirTituloPantallaGrande,
  describirDesenlace,
  TOKENS_PACTOMETRO_DEFECTO,
} from "./pactometro-utils";

describe("construirPorcionesMedidor", () => {
  it("coloca primero los síes (opacidad 1), luego el resto y al final los noes (opacidad 0.55)", () => {
    const seleccion = {
      "1": "si" as const,
      "13": "si" as const,
      "42": "abstencion" as const,
      "7": "no" as const,
      "6": "no" as const,
    };
    const resultado = evaluarPactometro(PARTIDOS_2023_OFICIAL, seleccion);
    const porciones = construirPorcionesMedidor(
      PARTIDOS_2023_OFICIAL,
      seleccion,
      resultado,
      "claro",
      TOKENS_PACTOMETRO_DEFECTO.claro,
    );

    const bloques = porciones.map((p) => p.bloque);
    expect(bloques).toEqual(["si", "si", "resto", "no", "no"]);
    expect(porciones.filter((p) => p.bloque === "si").every((p) => p.opacity === 1)).toBe(true);
    expect(porciones.filter((p) => p.bloque === "no").every((p) => p.opacity === 0.55)).toBe(true);

    const suma = porciones.reduce((acc, p) => acc + p.value, 0);
    expect(suma).toBe(350);
  });

  it("muestra solo Resto de 350 cuando no hay ningún partido seleccionado", () => {
    const resultado = evaluarPactometro(PARTIDOS_2023_OFICIAL, {});
    const porciones = construirPorcionesMedidor(
      PARTIDOS_2023_OFICIAL,
      {},
      resultado,
      "oscuro",
      TOKENS_PACTOMETRO_DEFECTO.oscuro,
    );
    expect(porciones).toHaveLength(1);
    expect(porciones[0]).toMatchObject({
      name: "Resto",
      value: 350,
      bloque: "resto",
      color: TOKENS_PACTOMETRO_DEFECTO.oscuro.surface2,
    });
  });

  it("omite partidos con 0 escaños para no distorsionar el arco", () => {
    const conCero = [
      ...PARTIDOS_2023_OFICIAL,
      { clave: "21", siglas: "TERUEL", color: "#01653F", escanos: 0 },
    ];
    const seleccion = { "1": "si" as const, "21": "si" as const };
    const resultado = evaluarPactometro(conCero, seleccion);
    const porciones = construirPorcionesMedidor(
      conCero,
      seleccion,
      resultado,
      "claro",
      TOKENS_PACTOMETRO_DEFECTO.claro,
    );
    expect(porciones.some((p) => p.clave === "21")).toBe(false);
  });
});

describe("describirDesenlace", () => {
  it("indica estado vacío cuando no hay selección", () => {
    const r = evaluarPactometro(PARTIDOS_2023_OFICIAL, {});
    const desc = describirDesenlace(r);
    expect(desc.tono).toBe("neutro");
    expect(desc.insignia).toBe("Sin selección");
  });

  it("indica primera votación con tono bien cuando sí >= 176", () => {
    const pacto = PACTOS_PREDEFINIDOS[0]!;
    const sel = aplicarPactoPredefinido(pacto, PARTIDOS_2023_OFICIAL);
    const r = evaluarPactometro(PARTIDOS_2023_OFICIAL, sel);
    const desc = describirDesenlace(r);
    expect(desc.tono).toBe("bien");
    expect(desc.titular).toContain("primera votación");
    expect(desc.detalle).toContain("179");
  });

  it("indica segunda votación con tono aviso cuando 0 < no < si < 176", () => {
    const sel = {
      "1": "si" as const,
      "13": "si" as const,
      "12": "si" as const,
      "43": "si" as const,
      "133": "si" as const,
      "70": "si" as const,
      "109": "si" as const,
      "42": "abstencion" as const,
      "7": "no" as const,
      "6": "no" as const,
      "28": "no" as const,
      "67": "no" as const,
    };
    const r = evaluarPactometro(PARTIDOS_BISAGRA, sel);
    const desc = describirDesenlace(r);
    expect(desc.tono).toBe("aviso");
    expect(desc.titular).toContain("segunda votación");
    expect(desc.detalle).toContain("4 escaños");
  });

  it("indica sin mayoría en un empate 175-175", () => {
    const sel = {
      "7": "si" as const,
      "6": "si" as const,
      "67": "si" as const,
      "1": "no" as const,
      "13": "no" as const,
      "12": "no" as const,
      "43": "no" as const,
      "42": "no" as const,
      "133": "no" as const,
      "70": "no" as const,
    };
    const r = evaluarPactometro(PARTIDOS_EMPATE_175, sel);
    const desc = describirDesenlace(r);
    expect(desc.tono).toBe("neutro");
    expect(desc.titular).toContain("No sale");
    expect(desc.detalle).toContain("1 escaño");
  });
});

describe("agruparPartidosPorVoto y construirTituloPantallaGrande", () => {
  it("agrupa partidos en si, no, abstencion y sinDecidir", () => {
    const grupos = agruparPartidosPorVoto(PARTIDOS_2023_OFICIAL, {
      "1": "si",
      "7": "no",
      "42": "abstencion",
    });
    expect(grupos.si.map((p) => p.clave)).toEqual(["1"]);
    expect(grupos.no.map((p) => p.clave)).toEqual(["7"]);
    expect(grupos.abstencion.map((p) => p.clave)).toEqual(["42"]);
    expect(grupos.sinDecidir.length).toBe(PARTIDOS_2023_OFICIAL.length - 3);
  });

  it("construye título con pacto predefinido, siglas o por defecto", () => {
    expect(
      construirTituloPantallaGrande(PACTOS_PREDEFINIDOS[1]!, PARTIDOS_2023_OFICIAL, {
        "7": "si",
        "6": "si",
      }),
    ).toBe("Pactómetro · PP + VOX");

    expect(
      construirTituloPantallaGrande(null, PARTIDOS_2023_OFICIAL, {
        "1": "si",
        "7": "si",
      }),
    ).toBe("Pactómetro · PSOE + PP");

    expect(construirTituloPantallaGrande(null, PARTIDOS_2023_OFICIAL, {})).toBe("Pactómetro");
  });
});
