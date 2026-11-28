import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  repartoDHondt,
  repartoPorCircunscripciones,
  sumarEscanos,
  type Circunscripcion,
} from "./dhondt";

describe("repartoDHondt", () => {
  it("reparte como el ejemplo de la LOREG (art. 163)", () => {
    // Ejemplo oficial: 480.000 votos válidos, 8 escaños, seis candidaturas.
    const r = repartoDHondt(
      [
        { id: "A", votos: 168000 },
        { id: "B", votos: 104000 },
        { id: "C", votos: 72000 },
        { id: "D", votos: 64000 },
        { id: "E", votos: 40000 },
        { id: "F", votos: 32000 },
      ],
      8,
      { votosValidos: 480000 },
    );
    expect(r).toEqual({ A: 4, B: 2, C: 1, D: 1, E: 0, F: 0 });
  });

  it("excluye a quien no llega al 3 % de los votos válidos (con blancos)", () => {
    // 1.000 válidos: C tiene 29 (2,9 %) y queda fuera aunque su cociente diera escaño.
    const r = repartoDHondt(
      [
        { id: "A", votos: 500 },
        { id: "B", votos: 400 },
        { id: "C", votos: 29 },
      ],
      30,
      { votosValidos: 1000 },
    );
    expect(r.C).toBe(0);
    expect(r.A! + r.B!).toBe(30);
  });

  it("admite justo el 3 %", () => {
    const r = repartoDHondt(
      [
        { id: "A", votos: 970 },
        { id: "B", votos: 30 },
      ],
      100,
      { votosValidos: 1000 },
    );
    expect(r.B).toBe(3);
  });

  it("en empate de cocientes gana quien tiene más votos totales", () => {
    // Tercer escaño: A 300/3 = 100 frente a B 100/1 = 100. Gana A (más votos).
    const r = repartoDHondt(
      [
        { id: "B", votos: 100 },
        { id: "A", votos: 300 },
      ],
      3,
      { umbral: 0 },
    );
    expect(r).toEqual({ A: 3, B: 0 });
  });

  it("en empate total decide el orden de la lista", () => {
    const r = repartoDHondt(
      [
        { id: "X", votos: 100 },
        { id: "Y", votos: 100 },
      ],
      1,
    );
    expect(r).toEqual({ X: 1, Y: 0 });
  });

  it("sin votos no reparte y devuelve todas las candidaturas a 0", () => {
    expect(repartoDHondt([{ id: "A", votos: 0 }], 3)).toEqual({ A: 0 });
  });

  it("rechaza datos no válidos", () => {
    expect(() => repartoDHondt([], -1)).toThrow(RangeError);
    expect(() => repartoDHondt([{ id: "A", votos: -5 }], 1)).toThrow(RangeError);
    expect(() =>
      repartoDHondt(
        [
          { id: "A", votos: 1 },
          { id: "A", votos: 2 },
        ],
        1,
      ),
    ).toThrow(/duplicada/);
  });
});

describe("sumarEscanos", () => {
  it("suma por clave y omite ceros", () => {
    expect(
      sumarEscanos([
        { A: 2, B: 0 },
        { A: 1, C: 3 },
      ]),
    ).toEqual({ A: 3, C: 3 });
  });
});

// --- Generales 2023: datos reales de la API oficial (escrutinioAnt de cada circunscripción) ---

interface ValorApi {
  pro: number;
  def: number;
}
interface PartidoApi {
  codigo: string;
  votos: ValorApi;
  cargos: ValorApi;
}
interface AmbitoApi {
  nombre: string;
  id: { scopeId: string };
  escrutinioAnt: Array<{ convocatoria: string; votosValidos: ValorApi; partidos: PartidoApi[] }>;
}

function circunscripciones2023(): Array<
  Circunscripcion & { nombre: string; oficial: Record<string, number> }
> {
  const url = new URL(
    "../../../data/samples/29n/getScopeData-espana-noche-provincias.json",
    import.meta.url,
  );
  const json = JSON.parse(readFileSync(url, "utf8")) as { mapa: AmbitoApi[] };
  return json.mapa.map((a) => {
    const ant = a.escrutinioAnt[0]!;
    expect(ant.convocatoria).toBe("07-23");
    const oficial: Record<string, number> = {};
    for (const p of ant.partidos) oficial[p.codigo] = p.cargos.def;
    return {
      id: a.id.scopeId,
      nombre: a.nombre,
      escanos: ant.partidos.reduce((s, p) => s + p.cargos.def, 0),
      votosValidos: ant.votosValidos.def,
      candidaturas: ant.partidos.map((p) => ({ id: p.codigo, votos: p.votos.def })),
      oficial,
    };
  });
}

describe("Generales 2023 (datos oficiales definitivos)", () => {
  const circs = circunscripciones2023();

  it("hay 52 circunscripciones y 350 escaños", () => {
    expect(circs).toHaveLength(52);
    expect(circs.reduce((s, c) => s + c.escanos, 0)).toBe(350);
  });

  it.each(circs.map((c) => [c.nombre, c] as const))(
    "%s: D'Hondt reproduce el reparto oficial",
    (_nombre, c) => {
      expect(repartoDHondt(c.candidaturas, c.escanos, { votosValidos: c.votosValidos })).toEqual(
        c.oficial,
      );
    },
  );

  it("el total nacional coincide con el oficial (PP 137, PSOE 121, VOX 33, SUMAR 31…)", () => {
    const { total } = repartoPorCircunscripciones(circs);
    const oficial = sumarEscanos(circs.map((c) => c.oficial));
    expect(total).toEqual(oficial);

    // Un partido concurre con códigos distintos según el territorio: se agrupa con el
    // catálogo oficial (agrupación) para obtener el total por partido.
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
          { partidos: Record<string, { siglas: string; agrupacion: string }> }
        >;
      }>;
    };
    const partidos2023 = catalogo.elecciones.find((e) => e.eleccion === 2)!.convocatoria["07-23"]!
      .partidos;
    const porSiglas: Record<string, number> = {};
    for (const [codigo, n] of Object.entries(total)) {
      const agrupacion = partidos2023[codigo]?.agrupacion ?? codigo;
      const siglas = partidos2023[agrupacion]?.siglas ?? agrupacion;
      porSiglas[siglas] = (porSiglas[siglas] ?? 0) + n;
    }
    expect(porSiglas).toMatchObject({ PP: 137, PSOE: 121, VOX: 33, SUMAR: 31 });
    expect(Object.values(porSiglas).reduce((s, n) => s + n, 0)).toBe(350);
  });
});
