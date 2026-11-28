import { describe, expect, it } from "vitest";
import { loadDashboardResumenFixture } from "@/lib/sources";
import {
  alternarVoto,
  aplicarPactoPredefinido,
  ESCENARIOS_PACTOMETRO,
  estadoASearchParams,
  estadoDesdeSearchParams,
  estadoInicialPactometro,
  evaluarPactometro,
  identificarPactoActivo,
  PACTOS_PREDEFINIDOS,
  PARTIDOS_2023_OFICIAL,
  PARTIDOS_BISAGRA,
  PARTIDOS_EMPATE_175,
  PARTIDOS_NINGUN_BLOQUE,
  partidosDesdeResumen,
  reconciliarPartidosDirecto,
  reiniciarSeleccion,
  type PartidoPactometro,
} from "./index";

describe("lógica pura del pactómetro (PM-02)", () => {
  it("alterna el voto de un partido y lo deja sin decidir al repetir el toque", () => {
    let sel = estadoInicialPactometro().seleccion;
    sel = alternarVoto(sel, "1", "si");
    expect(sel).toEqual({ "1": "si" });

    sel = alternarVoto(sel, "1", "no");
    expect(sel).toEqual({ "1": "no" });

    sel = alternarVoto(sel, "1", "no");
    expect(sel).toEqual({});

    sel = alternarVoto(sel, "7", "abstencion");
    expect(reiniciarSeleccion()).toEqual({});
  });

  it("evalúa correctamente los 4 escenarios mock (todos suman 350 escaños)", () => {
    for (const esc of Object.values(ESCENARIOS_PACTOMETRO)) {
      const total = esc.partidos.reduce((s, p) => s + p.escanos, 0);
      expect(total, esc.id).toBe(350);
    }

    // 1. Resultado final de 2023: bloque de investidura -> 179 síes (1.ª votación)
    const r2023 = evaluarPactometro(
      PARTIDOS_2023_OFICIAL,
      ESCENARIOS_PACTOMETRO["resultado-2023"].seleccionInicial,
    );
    expect(r2023).toEqual({
      si: 179,
      no: 171,
      abstencion: 0,
      sinDecidir: 0,
      faltanParaMayoria: 0,
      desenlace: "primera",
    });

    // 2. Empate 175-175: no sale; con 1 abstención (UPN-PP pasa a abstención) tampoco; si un partido de No se abstiene -> 2.ª votación
    const empate = evaluarPactometro(
      PARTIDOS_EMPATE_175,
      ESCENARIOS_PACTOMETRO["empate-175"].seleccionInicial,
    );
    expect(empate).toEqual({
      si: 175,
      no: 175,
      abstencion: 0,
      sinDecidir: 0,
      faltanParaMayoria: 1,
      desenlace: "no-sale",
    });

    const empateConAbst = evaluarPactometro(
      PARTIDOS_EMPATE_175,
      alternarVoto(ESCENARIOS_PACTOMETRO["empate-175"].seleccionInicial, "70", "abstencion"),
    );
    expect(empateConAbst).toMatchObject({
      si: 175,
      no: 170,
      abstencion: 5,
      faltanParaMayoria: 1,
      desenlace: "segunda",
    });

    // 3. Ningún bloque llega: PP+VOX (158) vs bloque progresista (165) -> no sale, quedan 27 sin decidir
    const fragmentado = evaluarPactometro(
      PARTIDOS_NINGUN_BLOQUE,
      ESCENARIOS_PACTOMETRO["ningun-bloque"].seleccionInicial,
    );
    expect(fragmentado).toMatchObject({
      si: 158,
      no: 165,
      abstencion: 0,
      sinDecidir: 27,
      faltanParaMayoria: 18,
      desenlace: "no-sale",
    });

    // 4. Partido bisagra (JxCat, 8 escaños): decide entre no-sale, segunda y primera
    const baseBisagra = ESCENARIOS_PACTOMETRO["partido-bisagra"].seleccionInicial;
    expect(evaluarPactometro(PARTIDOS_BISAGRA, baseBisagra)).toMatchObject({
      si: 172,
      no: 170,
      abstencion: 8,
      faltanParaMayoria: 4,
      desenlace: "segunda",
    });
    expect(
      evaluarPactometro(PARTIDOS_BISAGRA, alternarVoto(baseBisagra, "42", "no")),
    ).toMatchObject({
      si: 172,
      no: 178,
      abstencion: 0,
      desenlace: "no-sale",
    });
    expect(
      evaluarPactometro(PARTIDOS_BISAGRA, alternarVoto(baseBisagra, "42", "si")),
    ).toMatchObject({
      si: 180,
      no: 170,
      abstencion: 0,
      faltanParaMayoria: 0,
      desenlace: "primera",
    });
  });

  it("aplica pactos predefinidos (Sí a sus partidos, No al resto) y los identifica", () => {
    const ppVox = PACTOS_PREDEFINIDOS.find((p) => p.id === "pp-vox")!;
    const sel = aplicarPactoPredefinido(ppVox, PARTIDOS_2023_OFICIAL);
    const res = evaluarPactometro(PARTIDOS_2023_OFICIAL, sel);
    expect(res).toMatchObject({
      si: 170,
      no: 180,
      abstencion: 0,
      sinDecidir: 0,
      faltanParaMayoria: 6,
      desenlace: "no-sale",
    });
    expect(identificarPactoActivo(PARTIDOS_2023_OFICIAL, sel)?.id).toBe("pp-vox");

    const invest2023 = PACTOS_PREDEFINIDOS.find((p) => p.id === "investidura-2023")!;
    const selInv = aplicarPactoPredefinido(invest2023, PARTIDOS_2023_OFICIAL);
    expect(evaluarPactometro(PARTIDOS_2023_OFICIAL, selInv)).toMatchObject({
      si: 179,
      no: 171,
      desenlace: "primera",
    });
  });

  it("serializa y parsea la URL compartible ignorando siglas desconocidas y aceptando alias como SUMAR", () => {
    const parsed = estadoDesdeSearchParams(
      "?si=PSOE,SUMAR,INVENTADO&no=PP,VOX,OTRO&abs=JUNTS&origen=2023&pantalla=1",
    );
    expect(parsed).toEqual({
      origen: "resultado-2023",
      pantallaGrande: true,
      seleccion: {
        "1": "si",
        "13": "si",
        "7": "no",
        "6": "no",
        "42": "abstencion",
      },
    });

    // Round-trip canónico
    const qs = estadoASearchParams(parsed).toString();
    expect(qs).toBe("si=FA%2CPSOE&no=PP%2CVOX&abs=JUNTS&origen=2023&pantalla=1");
    expect(estadoDesdeSearchParams(qs)).toEqual(parsed);

    // Sin parámetros -> estado por defecto
    expect(estadoDesdeSearchParams("")).toEqual(estadoInicialPactometro());
    expect(estadoASearchParams(estadoInicialPactometro()).toString()).toBe("");
  });

  it("recalcula cuando cambian los escaños en directo sin perder la selección ni partidos con 0 escaños", () => {
    const inicial: PartidoPactometro[] = [
      { clave: "1", siglas: "PSOE", color: "#e11318", escanos: 120 },
      { clave: "13", siglas: "FA", color: "#B8D856", escanos: 30 },
      { clave: "21", siglas: "TERUEL EXISTE", color: "#01653F", escanos: 1 },
      { clave: "7", siglas: "PP", color: "#0556a1", escanos: 140 },
    ];
    const seleccion = { "1": "si", "13": "si", "21": "si", "7": "no" } as const;

    // En la siguiente actualización Teruel Existe pierde su escaño y desaparece del reparto
    const siguiente: PartidoPactometro[] = [
      { clave: "1", siglas: "PSOE", color: "#e11318", escanos: 125 },
      { clave: "13", siglas: "FA", color: "#B8D856", escanos: 31 },
      { clave: "7", siglas: "PP", color: "#0556a1", escanos: 138 },
    ];

    const reconciliados = reconciliarPartidosDirecto(siguiente, seleccion, inicial);
    const teruel = reconciliados.find((p) => p.clave === "21");
    expect(teruel).toEqual({
      clave: "21",
      siglas: "TERUEL EXISTE",
      color: "#01653F",
      escanos: 0,
    });
    expect(evaluarPactometro(reconciliados, seleccion)).toMatchObject({
      si: 156,
      no: 138,
      desenlace: "segunda",
    });
  });

  it("traduce ResumenEnDirecto (directo y 2023) a PartidoPactometro ordenados ideológicamente", () => {
    const r100 = loadDashboardResumenFixture("resumen100");
    const directos = partidosDesdeResumen(r100, "directo");
    const de2023 = partidosDesdeResumen(r100, "resultado-2023");

    expect(directos.reduce((s, p) => s + p.escanos, 0)).toBe(350);
    expect(de2023.reduce((s, p) => s + p.escanos, 0)).toBe(350);
    expect(de2023.find((p) => p.clave === "13")?.siglas).toBe("SUMAR");
  });
});
