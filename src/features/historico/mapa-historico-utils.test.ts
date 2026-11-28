import { describe, expect, it } from "vitest";
import {
  getConvocatoriaConAnterior,
  getIndiceHistorico,
  getLinajesHistoricos,
} from "@/lib/historico/loader";
import {
  adaptarCircunscripcionesParaMapa,
  construirDetalleProvinciaHistorica,
  construirMetaPartidosHistoricos,
  etiquetaConvocatoriaAnterior,
} from "./mapa-historico-utils";

describe("mapa-historico-utils (HI-07)", () => {
  const indice = getIndiceHistorico();
  const { partidos: linajes } = getLinajesHistoricos();

  it("adapta las 52 circunscripciones de las 6 convocatorias con líder y % de voto válidos", () => {
    for (const meta of indice.convocatorias) {
      const pair = getConvocatoriaConAnterior(meta.id)!;
      const adaptadas = adaptarCircunscripcionesParaMapa(pair.convocatoria);

      expect(adaptadas).toHaveLength(52);
      const sumaEscanos = adaptadas.reduce((acc, c) => acc + c.escanosEnJuego, 0);
      expect(sumaEscanos).toBe(350);

      for (const c of adaptadas) {
        expect(c.porcEscrutado).toBe(100);
        expect(c.participacion).toBeGreaterThan(0);
        expect(c.lider).not.toBeNull();
        expect(c.lider!.escanos).toBeGreaterThan(0);
        expect(c.lider!.porcentaje).toBeGreaterThan(0);
      }
    }
  });

  it("construye el detalle de Madrid en 23J 2023 con variación respecto a 10N 2019", () => {
    const pair = getConvocatoriaConAnterior("07-23")!;
    const detalle = construirDetalleProvinciaHistorica(
      pair.convocatoria,
      pair.anterior,
      "28",
      linajes,
    );

    expect(detalle).not.toBeNull();
    expect(detalle!.nombre).toMatch(/Madrid/i);
    expect(detalle!.escanosEnJuego).toBe(37);
    expect(detalle!.participacion).toBeGreaterThan(60);
    expect(detalle!.participacionAnterior).not.toBeNull();
    expect(detalle!.deltaParticipacion).not.toBeNull();
    expect(detalle!.votosValidos).toBeGreaterThan(3_000_000);

    const pp = detalle!.partidos.find((p) => p.partidoId === "pp");
    const sumar = detalle!.partidos.find((p) => p.partidoId === "sumar");
    expect(pp).toMatchObject({
      siglas: "PP",
      escanos: 16,
      escanosAnterior: 10,
      variacionEscanos: 6,
    });
    expect(sumar).toMatchObject({ siglas: "SUMAR", escanosAnterior: null, variacionEscanos: null });
    expect(sumar!.etiquetaHoy).toContain("FA");
  });

  it("en 20N 2011 (sin convocatoria anterior) deja las variaciones en null", () => {
    const pair = getConvocatoriaConAnterior("11-11")!;
    const detalle = construirDetalleProvinciaHistorica(
      pair.convocatoria,
      pair.anterior,
      "28",
      linajes,
    );

    expect(detalle).not.toBeNull();
    expect(detalle!.participacionAnterior).toBeNull();
    expect(detalle!.deltaParticipacion).toBeNull();
    expect(detalle!.partidos.every((p) => p.variacionEscanos === null)).toBe(true);
    expect(etiquetaConvocatoriaAnterior(pair.anterior, indice.convocatorias)).toBeNull();
  });

  it("mapea linajes a MetaPartido y formatea etiquetas de convocatoria anterior", () => {
    const metas = construirMetaPartidosHistoricos(linajes);
    expect(metas.pp).toMatchObject({ siglas: "PP", color: "#0556A1" });
    expect(metas.sumar).toMatchObject({ siglas: "SUMAR", color: "#FF0B57" });

    const pair = getConvocatoriaConAnterior("07-23")!;
    expect(etiquetaConvocatoriaAnterior(pair.anterior, indice.convocatorias)).toBe("10N 2019");
  });
});
