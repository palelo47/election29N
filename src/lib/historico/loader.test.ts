import { describe, expect, it, beforeEach } from "vitest";
import { GET } from "@/app/api/historico/[convocatoria]/route";
import {
  getConvocatoriaConAnterior,
  getConvocatoriaHistorica,
  getIndiceHistorico,
  getLinajesHistoricos,
  resetHistoricoCache,
} from "./loader";
import { agruparComoHoy, variacionEscanos } from "./types";

describe("datos históricos y cargador (HI-03)", () => {
  beforeEach(() => {
    resetHistoricoCache();
  });

  it("carga index.json con las 6 convocatorias ordenadas de la más reciente a la más antigua", () => {
    const indice = getIndiceHistorico();
    expect(indice.convocatorias.map((c) => c.id)).toEqual([
      "07-23",
      "11-19",
      "04-19",
      "06-16",
      "12-15",
      "11-11",
    ]);
    for (let i = 1; i < indice.convocatorias.length; i++) {
      expect(indice.convocatorias[i - 1]!.fecha > indice.convocatorias[i]!.fecha).toBe(true);
    }
  });

  it("valida esquema, 350 escaños exactos, 52 circunscripciones e integridad de linajes en las 6 convocatorias", () => {
    const indice = getIndiceHistorico();
    const { partidos: linajes } = getLinajesHistoricos();

    for (const meta of indice.convocatorias) {
      const conv = getConvocatoriaHistorica(meta.id);
      expect(conv).not.toBeNull();
      if (!conv) continue;

      expect(conv.id).toBe(meta.id);
      expect(conv.totalEscanos).toBe(350);
      expect(conv.circunscripciones).toHaveLength(52);
      expect(conv.evolucion.origen).toBe(meta.origenEvolucion);

      // Suma exacta de escaños nacionales y provinciales
      const sumNac = conv.partidos.reduce((s, p) => s + p.escanos, 0);
      expect(sumNac).toBe(350);
      const sumProv = conv.circunscripciones.reduce(
        (s, c) => s + Object.values(c.escanos).reduce((a, b) => a + b, 0),
        0,
      );
      expect(sumProv).toBe(350);

      // Consistencia de totales electorales
      expect(conv.totales.votosValidos).toBe(
        conv.totales.votosCandidaturas + conv.totales.votosBlancos,
      );
      expect(conv.totales.censo).toBe(
        conv.totales.votosValidos + conv.totales.votosNulos + conv.totales.abstencion,
      );

      // Todos los partidoId referenciados existen en linajes.json
      for (const p of conv.partidos) {
        expect(linajes[p.partidoId], `Falta linaje para ${meta.id}:${p.partidoId}`).toBeDefined();
      }
      for (const c of conv.circunscripciones) {
        expect(linajes[c.ganador]).toBeDefined();
        expect(c.participacion).toBeGreaterThan(0);
        expect(c.votosValidos).toBeGreaterThan(0);
        expect(c.partidos.length).toBeGreaterThan(0);
        for (const pid of Object.keys(c.escanos)) {
          expect(linajes[pid]).toBeDefined();
        }
        for (const p of c.partidos) {
          expect(
            linajes[p.partidoId],
            `Falta linaje provincial ${meta.id}:${c.codigo}:${p.partidoId}`,
          ).toBeDefined();
        }
      }

      // agruparComoHoy conserva exactamente los 350 escaños
      const agrupados = agruparComoHoy(conv.partidos, linajes);
      expect(agrupados.reduce((s, g) => s + g.escanos, 0)).toBe(350);
    }
  });

  it("valida las series de evolución municipal (2011-2019N) y su cuadre exacto al 100 %", () => {
    const conSerie = ["11-19", "04-19", "06-16", "12-15", "11-11"];
    for (const id of conSerie) {
      const conv = getConvocatoriaHistorica(id)!;
      expect(conv.evolucion.origen).toBe("reconstruida_municipal");
      expect(conv.evolucion.puntos.length).toBeGreaterThanOrEqual(15);

      // Porcentajes estrictamente crecientes y cierre en 100 %
      const pts = conv.evolucion.puntos;
      for (let i = 1; i < pts.length; i++) {
        expect(pts[i]!.porcEscrutado).toBeGreaterThan(pts[i - 1]!.porcEscrutado);
      }
      const ultimo = pts[pts.length - 1]!;
      expect(ultimo.porcEscrutado).toBe(100);
      expect(Object.values(ultimo.escanos).reduce((a, b) => a + b, 0)).toBe(350);

      // El cierre al 100 % coincide exactamente partido a partido con el resultado oficial
      for (const p of conv.partidos) {
        if (p.escanos > 0) {
          expect(ultimo.escanos[p.partidoId]).toBe(p.escanos);
        }
      }
    }
  });

  it("calcula variaciones exactas entre convocatorias consecutivas (p. ej. 23J vs 10N)", () => {
    const pair = getConvocatoriaConAnterior("07-23");
    expect(pair).not.toBeNull();
    expect(pair?.anterior?.id).toBe("11-19");

    const actual = pair!.convocatoria.partidos;
    const anterior = pair!.anterior!.partidos;
    expect(variacionEscanos("pp", actual, anterior)).toBe(48); // 137 - 89
    expect(variacionEscanos("psoe", actual, anterior)).toBe(1); // 121 - 120
    expect(variacionEscanos("vox", actual, anterior)).toBe(-19); // 33 - 52
    expect(variacionEscanos("sumar", actual, anterior)).toBeNull(); // nueva marca en 2023
  });

  it("rechaza identificadores inválidos o path traversal y responde con caché en /api/historico/[convocatoria]", async () => {
    expect(getConvocatoriaHistorica("../index")).toBeNull();
    expect(getConvocatoriaHistorica("99-99")).toBeNull();

    const okRes = await GET(new Request("http://localhost/api/historico/11-19"), {
      params: Promise.resolve({ convocatoria: "11-19" }),
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toContain("s-maxage=86400");
    const body = (await okRes.json()) as {
      convocatoria: { id: string; totalEscanos: number };
      anterior: { id: string } | null;
    };
    expect(body.convocatoria.id).toBe("11-19");
    expect(body.convocatoria.totalEscanos).toBe(350);
    expect(body.anterior?.id).toBe("04-19");

    const notFound = await GET(new Request("http://localhost/api/historico/invalid"), {
      params: Promise.resolve({ convocatoria: "../linajes" }),
    });
    expect(notFound.status).toBe(404);
  });
});
