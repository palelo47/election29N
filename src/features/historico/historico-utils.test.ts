import { describe, expect, it } from "vitest";
import {
  getConvocatoriaConAnterior,
  getIndiceHistorico,
  getLinajesHistoricos,
} from "@/lib/historico/loader";
import {
  calcularDeltaParticipacion,
  construirFilasTabla,
  resolverConvocatoriaInicial,
  resumenMayoria,
} from "./historico-utils";

describe("historico-utils (HI-04)", () => {
  const indice = getIndiceHistorico();
  const { partidos: linajes } = getLinajesHistoricos();

  it("resuelve la convocatoria inicial desde ?eleccion= con fallback a la más reciente", () => {
    expect(resolverConvocatoriaInicial("11-19", indice.convocatorias)).toBe("11-19");
    expect(resolverConvocatoriaInicial("11-11", indice.convocatorias)).toBe("11-11");
    expect(resolverConvocatoriaInicial(null, indice.convocatorias)).toBe("07-23");
    expect(resolverConvocatoriaInicial("invalida", indice.convocatorias)).toBe("07-23");
  });

  it("calcula el resumen frente a la mayoría absoluta (176) tanto sin mayoría como con mayoría", () => {
    const c23 = getConvocatoriaConAnterior("07-23")!;
    expect(resumenMayoria(c23.convocatoria, linajes)).toEqual({
      partidoId: "pp",
      siglas: "PP",
      escanos: 137,
      faltaParaMayoria: 39,
      tieneMayoriaAbsoluta: false,
    });

    const c11 = getConvocatoriaConAnterior("11-11")!;
    expect(resumenMayoria(c11.convocatoria, linajes)).toEqual({
      partidoId: "pp",
      siglas: "PP",
      escanos: 186,
      faltaParaMayoria: 0,
      tieneMayoriaAbsoluta: true,
    });
  });

  it("calcula la variación de participación respecto a la convocatoria anterior", () => {
    const c23 = getConvocatoriaConAnterior("07-23")!;
    const delta23 = calcularDeltaParticipacion(
      c23.convocatoria,
      c23.anterior,
      indice.convocatorias,
    );
    expect(delta23).not.toBeNull();
    expect(delta23?.etiquetaAnterior).toBe("10N 2019");
    expect(delta23?.delta).toBeCloseTo(
      c23.convocatoria.totales.participacion - c23.anterior!.totales.participacion,
      2,
    );

    const c11 = getConvocatoriaConAnterior("11-11")!;
    expect(
      calcularDeltaParticipacion(c11.convocatoria, c11.anterior, indice.convocatorias),
    ).toBeNull();
  });

  it("construye las filas de la tabla con siglas, variaciones y equivalencias 2026 limpias", () => {
    const c23 = getConvocatoriaConAnterior("07-23")!;
    const filas = construirFilasTabla(c23.convocatoria, c23.anterior, linajes);
    expect(filas).toHaveLength(11); // 11 partidos con escaño en 23J
    expect(filas[0]).toMatchObject({
      partidoId: "pp",
      siglas: "PP",
      escanos: 137,
      variacion: 48,
      etiquetaHoy: "PP",
    });

    const sumar = filas.find((f) => f.partidoId === "sumar");
    expect(sumar).toMatchObject({
      siglas: "SUMAR",
      escanos: 31,
      variacion: null,
      tieneAnterior: true,
      etiquetaHoy: "FA + Podemos + Compromís",
    });

    const todas = construirFilasTabla(c23.convocatoria, c23.anterior, linajes, {
      soloConEscanos: false,
    });
    expect(todas.length).toBeGreaterThan(filas.length);
  });
});
