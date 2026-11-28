import { describe, expect, it } from "vitest";
import {
  FIXTURE_PORRA_CATALUNYA,
  FIXTURE_PORRA_CON_PREGUNTAS,
  FIXTURE_PORRA_ESPANA,
  getPorraFixture,
} from "./fixtures";
import {
  construirPayloadParticipacion,
  formatCierrePorra,
  mapearErrorParticipacion,
  sumarEscanos,
  validarFormularioPorra,
} from "./form-utils";

describe("porra form-utils", () => {
  it("formatea la fecha de cierre en hora peninsular", () => {
    expect(formatCierrePorra("2026-11-29T19:00:00.000Z")).toBe("20:00 del 29 de noviembre");
  });

  it("valida una participación completa para España (350 escaños)", () => {
    const res = validarFormularioPorra(FIXTURE_PORRA_ESPANA, {
      nombre: "Marta",
      nota: "Gana el bloque por la mínima",
      escanos: { pp: 141, psoe: 112, vox: 38, fa: 21, regionalistas: 38 },
      respuestas: {},
    });

    expect(res.valido).toBe(true);
    expect(res.sumaEscanos).toBe(350);
    expect(res.errores).toEqual({});
  });

  it("valida una participación completa para Catalunya (48 escaños)", () => {
    const res = validarFormularioPorra(FIXTURE_PORRA_CATALUNYA, {
      nombre: "Jordi",
      nota: "",
      escanos: { psc: 16, erc: 12, junts: 5, pp: 6, vox: 6, comuns: 3, otros: 0 },
      respuestas: {},
    });

    expect(res.valido).toBe(true);
    expect(res.sumaEscanos).toBe(48);
  });

  it("rechaza nombre corto, nota excesiva y suma de escaños incompleta", () => {
    const res = validarFormularioPorra(FIXTURE_PORRA_ESPANA, {
      nombre: "A",
      nota: "x".repeat(281),
      escanos: { pp: 100, psoe: 100, vox: 0, fa: 0, regionalistas: 0 },
      respuestas: {},
    });

    expect(res.valido).toBe(false);
    expect(res.errores.nombre).toBeDefined();
    expect(res.errores.nota).toBeDefined();
    expect(res.errores.escanos).toContain("350");
  });

  it("exige respuestas obligatorias en preguntas extra", () => {
    const sinRespuesta = validarFormularioPorra(FIXTURE_PORRA_CON_PREGUNTAS, {
      nombre: "Laia",
      nota: "",
      escanos: { psc: 16, erc: 12, junts: 5, pp: 6, vox: 6, comuns: 3, otros: 0 },
      respuestas: {},
    });
    expect(sinRespuesta.valido).toBe(false);
    expect(sinRespuesta.errores["respuestas.habra_mayoria"]).toBeDefined();

    const conRespuesta = validarFormularioPorra(FIXTURE_PORRA_CON_PREGUNTAS, {
      nombre: "Laia",
      nota: "",
      escanos: { psc: 16, erc: 12, junts: 5, pp: 6, vox: 6, comuns: 3, otros: 0 },
      respuestas: { habra_mayoria: false, sorpresa: "  " },
    });
    expect(conRespuesta.valido).toBe(true);

    const payload = construirPayloadParticipacion(FIXTURE_PORRA_CON_PREGUNTAS, {
      nombre: "  Laia  ",
      nota: "  Vamos  ",
      escanos: { psc: 16, erc: 12, junts: 5, pp: 6, vox: 6, comuns: 3, otros: 0 },
      respuestas: { habra_mayoria: false, sorpresa: "   " },
    });
    expect(payload.nombre).toBe("Laia");
    expect(payload.nota).toBe("Vamos");
    expect(payload.respuestas).toEqual({ habra_mayoria: false });
  });

  it("suma solo opciones válidas de la porra", () => {
    expect(
      sumarEscanos(FIXTURE_PORRA_ESPANA, {
        pp: 140,
        psoe: 110,
        vox: 40,
        fa: 20,
        regionalistas: 40,
        desconocido: 99,
      }),
    ).toBe(350);
  });

  it("mapea correctamente cada código de error del backend", () => {
    expect(mapearErrorParticipacion(404, { error: "no_encontrada" })).toEqual({
      tipo: "no_encontrada",
    });
    expect(mapearErrorParticipacion(409, { error: "cerrada" })).toEqual({ tipo: "cerrada" });
    expect(mapearErrorParticipacion(409, { error: "llena" })).toEqual({ tipo: "llena" });
    expect(mapearErrorParticipacion(429, { error: "demasiadas_peticiones" }).tipo).toBe(
      "rate_limit",
    );
    expect(
      mapearErrorParticipacion(400, {
        error: "invalida",
        campos: { nombre: "Nombre demasiado corto." },
      }),
    ).toMatchObject({
      tipo: "validacion",
      campos: { nombre: "Nombre demasiado corto." },
    });
    expect(mapearErrorParticipacion(503, null).tipo).toBe("red");
  });

  it("resuelve fixtures locales para desarrollo y tests", () => {
    expect(getPorraFixture("espana")?.tipo).toBe("espana");
    expect(getPorraFixture("catalunya")?.tipo).toBe("catalunya");
    expect(getPorraFixture("cerrada")?.aceptaParticipaciones).toBe(false);
    expect(getPorraFixture("inexistente")).toBeNull();
  });
});
