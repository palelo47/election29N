import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearCatalogCacheForTest,
  getEstadoEnDirecto,
  getResumenEnDirecto,
  MemoryLiveStore,
} from "@/lib/sources";
import { buildCatalogoPartidos, normalizeResumen } from "@/lib/sources/normalizer";
import {
  catalogoPartidosRespaldo,
  RTVE_MAPA_URL_POR_DEFECTO,
  rtveARawScope,
  rtveMapaSchema,
  type RtveMapa,
} from "@/lib/sources/respaldo-rtve";

const muestra = (f: string) =>
  readFileSync(path.join(process.cwd(), "data", "samples", "29n", f), "utf8");

/** El mapa.json real de RTVE (29/11, aún a cero) con cifras de 2023 en España y Madrid. */
function mapaConDatos(pct: number): RtveMapa {
  const mapa = rtveMapaSchema.parse(JSON.parse(muestra("rtve-2026-mapa.json")));
  const poner = (idProvincia: number, escanos: Record<string, number>) => {
    const zona = mapa.mapa.zonas.find((z) => z.id_provincia === idProvincia)!;
    zona.escrutado = pct;
    zona.participacion = 66.6;
    for (const p of zona.partidos) {
      p.escanos = escanos[p.cod_candidatura] ?? 0;
      p.votos = p.escanos * 50_000;
      p.porcentaje = p.escanos / 3.5;
    }
  };
  // PP 7, PSOE 1, VOX 6, FA 13, ERC 43, Junts 42 (códigos de candidatura de 2026)
  poner(99, { "7": 137, "1": 121, "6": 33, "13": 31, "43": 7, "42": 7 });
  poner(28, { "7": 16, "1": 11, "6": 5, "13": 6 });
  return mapa;
}

function resumenDe(mapa: RtveMapa) {
  const raw = rtveARawScope(mapa, "2026-11-29T21:30:00.000Z");
  const cat = catalogoPartidosRespaldo();
  return normalizeResumen(
    raw,
    buildCatalogoPartidos(cat, "congreso", "11-26"),
    buildCatalogoPartidos(cat, "congreso", "07-23"),
    { eleccion: "congreso", actualizadoEn: "2026-11-29T21:30:00.000Z", modo: "directo" },
  );
}

describe("respaldo de RTVE", () => {
  beforeEach(() => clearCatalogCacheForTest());

  it("el mapa.json real valida: España y las 52 circunscripciones", () => {
    const mapa = rtveMapaSchema.parse(JSON.parse(muestra("rtve-2026-mapa.json")));
    expect(mapa.mapa.zonas).toHaveLength(53);
    const r = resumenDe(mapa);
    expect(r.circunscripciones).toHaveLength(52);
    expect(r.circunscripciones.reduce((s, c) => s + c.escanosEnJuego, 0)).toBe(350);
    expect(r.nacional.porcEscrutado).toBe(0);
    // La comparación con 2023 viene de la plantilla oficial
    expect(r.anterior?.partidos.reduce((s, p) => s + p.escanos, 0)).toBe(350);
  });

  it("traduce los códigos de candidatura a las agrupaciones del catálogo oficial", () => {
    const r = resumenDe(mapaConDatos(62.5));
    expect(r.nacional.porcEscrutado).toBe(62.5);
    const escanos = Object.fromEntries(
      r.nacional.partidos.map((p) => [r.partidos[p.agrupacion]?.siglas, p.escanos]),
    );
    expect(escanos).toMatchObject({ PP: 137, PSOE: 121, VOX: 33 });
    expect(r.nacional.partidos.reduce((s, p) => s + p.escanos, 0)).toBe(336);
    const madrid = r.circunscripciones.find((c) => c.codigo === "28")!;
    // Madrid: el scopeId oficial y los 38 escaños de 2026, de la plantilla
    expect(madrid.ambitoId).toBe("000000000000000000000b0e");
    expect(madrid.escanosEnJuego).toBe(38);
    expect(Object.values(madrid.escanos).reduce((s, n) => s + n, 0)).toBe(38);
    expect(madrid.porcEscrutado).toBe(62.5);
  });

  it("si la API oficial falla y nadie mantiene Redis, sirve RTVE como dato bueno (origen rtve)", async () => {
    const store = new MemoryLiveStore();
    const mapa = mapaConDatos(40);
    const fetchImpl: typeof fetch = async (input) =>
      String(input) === RTVE_MAPA_URL_POR_DEFECTO
        ? new Response(JSON.stringify(mapa), { status: 200 })
        : new Response("Forbidden", { status: 403 });

    const r = await getResumenEnDirecto("congreso", {
      store,
      env: { ELECTION_SIMULATION: "false" },
      client: { fetchImpl },
    });
    expect(r.stale).toBe(false);
    expect(r.nacional.porcEscrutado).toBe(40);
    expect(await store.getMeta()).toMatchObject({ origen: "rtve", error: null });

    const estado = await getEstadoEnDirecto({
      store,
      env: { ELECTION_SIMULATION: "false" },
      client: { fetchImpl },
    });
    expect(estado).toMatchObject({ abierto: true, stale: false });
  });

  it("nunca retrocede: si RTVE va por detrás de lo guardado, sirve lo guardado (desactualizado)", async () => {
    const store = new MemoryLiveStore();
    const guardado = resumenDe(mapaConDatos(80));
    await store.setResumen("congreso", {
      ...guardado,
      nacional: { ...guardado.nacional, actualizadoEn: "2026-11-29T20:00:00.000Z" },
    });
    const fetchImpl: typeof fetch = async (input) =>
      String(input) === RTVE_MAPA_URL_POR_DEFECTO
        ? new Response(JSON.stringify(mapaConDatos(30)), { status: 200 })
        : new Response("Forbidden", { status: 403 });

    const r = await getResumenEnDirecto("congreso", {
      store,
      env: { ELECTION_SIMULATION: "false" },
      client: { fetchImpl },
    });
    expect(r.stale).toBe(true);
    expect(r.nacional.porcEscrutado).toBe(80);
  });

  it("se puede apagar con LIVE_RESPALDO_RTVE=false", async () => {
    const fetchImpl: typeof fetch = async (input) =>
      String(input) === RTVE_MAPA_URL_POR_DEFECTO
        ? new Response(JSON.stringify(mapaConDatos(40)), { status: 200 })
        : new Response("Forbidden", { status: 403 });
    await expect(
      getResumenEnDirecto("congreso", {
        store: new MemoryLiveStore(),
        env: { ELECTION_SIMULATION: "false", LIVE_RESPALDO_RTVE: "false" },
        client: { fetchImpl },
      }),
    ).rejects.toThrow("403");
  });
});
