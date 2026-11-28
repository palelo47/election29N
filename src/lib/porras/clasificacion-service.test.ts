import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPorraAdmin } from "./admin-service";
import {
  finalizarPorraAdmin,
  getClasificacionPorraAdmin,
  obtenerResultadoConMemo,
  resetMemoResultadoForTest,
} from "./clasificacion-service";
import { MemoryPorrasKv } from "./redis";
import {
  getResultadoRealPorra,
  porrasResultadoSimulado,
  type ResultadoRealPorra,
} from "./resultado-real";
import { calcularClasificacion } from "./scoring";
import { CLAVES_PORRAS, type FinalPorra, type Participacion } from "./types";

const REAL: ResultadoRealPorra = {
  tipo: "espana",
  porOpcion: { pp: 130, psoe: 110, vox: 50, fa: 25, regionalistas: 35 },
  porcEscrutado: 62.5,
  hayDatos: true,
  actualizadoEn: "2026-11-29T21:00:00.000Z",
  modo: "directo",
  stale: false,
};

async function porraConParticipaciones(kv: MemoryPorrasKv) {
  const creada = await createPorraAdmin({ nombre: "Oficina", tipo: "espana" }, { kv });
  if (!creada.ok) throw new Error("no creada");
  const id = creada.porra.id;
  const mk = (
    nombre: string,
    escanos: Record<string, number>,
    creadaEn: string,
  ): Participacion => ({
    id: randomUUID(),
    porraId: id,
    nombre,
    nota: "",
    escanos,
    respuestas: {},
    creadaEn,
  });
  const ps = [
    mk(
      "Ana",
      { pp: 140, psoe: 100, vox: 45, fa: 30, regionalistas: 35 },
      "2026-11-29T10:00:00.000Z",
    ),
    mk(
      "Bea",
      { pp: 120, psoe: 120, vox: 60, fa: 20, regionalistas: 30 },
      "2026-11-29T11:00:00.000Z",
    ),
    mk(
      "Cris",
      { pp: 150, psoe: 95, vox: 40, fa: 30, regionalistas: 35 },
      "2026-11-29T12:00:00.000Z",
    ),
  ];
  await kv.hset(
    CLAVES_PORRAS.participaciones(id),
    Object.fromEntries(ps.map((p) => [p.id, JSON.stringify(p)])),
  );
  return { id, ps };
}

describe("getClasificacionPorraAdmin (PR-11)", () => {
  beforeEach(() => resetMemoResultadoForTest());

  it("calcula la clasificación en directo con el resultado real", async () => {
    const kv = new MemoryPorrasKv();
    const { id } = await porraConParticipaciones(kv);
    const r = await getClasificacionPorraAdmin(id, { kv, obtenerResultado: async () => REAL });
    expect(r).not.toBeNull();
    expect(r!.fuente).toBe("directo");
    expect(r!.finalizadaEn).toBeNull();
    expect(r!.participantes).toBe(3);
    expect(r!.porra).toMatchObject({ id, nombre: "Oficina", tipo: "espana" });
    expect(r!.resultado.porcEscrutado).toBe(62.5);
    expect(r!.clasificacion!.filas.map((f) => f.nombre)).toEqual(["Bea", "Ana", "Cris"]);
  });

  it("sin datos de escrutinio no hay clasificación", async () => {
    const kv = new MemoryPorrasKv();
    const { id } = await porraConParticipaciones(kv);
    const r = await getClasificacionPorraAdmin(id, {
      kv,
      obtenerResultado: async () => ({ ...REAL, hayDatos: false, porcEscrutado: 0 }),
    });
    expect(r!.clasificacion).toBeNull();
    expect(r!.participantes).toBe(3);
  });

  it("devuelve null si la porra no existe o el id no es válido", async () => {
    const kv = new MemoryPorrasKv();
    const obtenerResultado = vi.fn(async () => REAL);
    expect(await getClasificacionPorraAdmin(randomUUID(), { kv, obtenerResultado })).toBeNull();
    expect(await getClasificacionPorraAdmin("nope", { kv, obtenerResultado })).toBeNull();
    expect(obtenerResultado).not.toHaveBeenCalled();
  });

  it("si está finalizada devuelve la foto y no consulta el directo", async () => {
    const kv = new MemoryPorrasKv();
    const { id, ps } = await porraConParticipaciones(kv);
    const final: FinalPorra = {
      porraId: id,
      finalizadaEn: "2026-11-30T00:10:00.000Z",
      resultado: REAL,
      clasificacion: calcularClasificacion("espana", ps, REAL.porOpcion),
    };
    await kv.set(CLAVES_PORRAS.final(id), JSON.stringify(final));
    const obtenerResultado = vi.fn(async () => ({ ...REAL, porcEscrutado: 99 }));
    const r = await getClasificacionPorraAdmin(id, { kv, obtenerResultado });
    expect(r!.fuente).toBe("final");
    expect(r!.finalizadaEn).toBe("2026-11-30T00:10:00.000Z");
    expect(r!.resultado.porcEscrutado).toBe(62.5);
    expect(obtenerResultado).not.toHaveBeenCalled();
  });
});

describe("obtenerResultadoConMemo", () => {
  it("lee la simulación y reutiliza el resultado durante unos segundos", async () => {
    resetMemoResultadoForTest();
    vi.stubEnv("ELECTION_SIMULATION", "true");
    try {
      const a = obtenerResultadoConMemo("espana");
      const b = obtenerResultadoConMemo("espana");
      expect(a).toBe(b);
      const r = await a;
      expect(r.modo).toBe("simulacion");
    } finally {
      vi.unstubAllEnvs();
      resetMemoResultadoForTest();
    }
  });
});

describe("sin escrutinio oficial y resultados simulados (PR-17)", () => {
  const ANTES = Date.parse("2026-11-28T15:00:00.000Z");
  const DURANTE = Date.parse("2026-11-29T22:00:00.000Z");

  beforeEach(() => resetMemoResultadoForTest());

  it("antes del 29N, si la fuente oficial falla, explica que no hay escrutinio (no es error)", async () => {
    const kv = new MemoryPorrasKv();
    const { id } = await porraConParticipaciones(kv);
    const r = await getClasificacionPorraAdmin(id, {
      kv,
      nowMs: () => ANTES,
      obtenerResultado: async () => {
        throw new Error("HTTP 404");
      },
    });
    expect(r!.clasificacion).toBeNull();
    expect(r!.motivoSinDatos).toBe("sin_escrutinio_oficial");
    expect(r!.resultado.hayDatos).toBe(false);
    expect(r!.participantes).toBe(3);
  });

  it("antes del 29N, la fuente oficial a 0 % también da el motivo", async () => {
    const kv = new MemoryPorrasKv();
    const { id } = await porraConParticipaciones(kv);
    const r = await getClasificacionPorraAdmin(id, {
      kv,
      nowMs: () => ANTES,
      obtenerResultado: async () => ({ ...REAL, hayDatos: false, porcEscrutado: 0 }),
    });
    expect(r!.motivoSinDatos).toBe("sin_escrutinio_oficial");
  });

  it("durante la noche, un fallo sin dato guardado sigue siendo un error real", async () => {
    const kv = new MemoryPorrasKv();
    const { id } = await porraConParticipaciones(kv);
    await expect(
      getClasificacionPorraAdmin(id, {
        kv,
        nowMs: () => DURANTE,
        obtenerResultado: async () => {
          throw new Error("caída");
        },
      }),
    ).rejects.toThrow("caída");
  });

  it("finalizar antes del 29N sin fuente oficial da sin_datos, no 503", async () => {
    const kv = new MemoryPorrasKv();
    const { id } = await porraConParticipaciones(kv);
    const r = await finalizarPorraAdmin(id, {
      kv,
      nowMs: () => ANTES,
      obtenerResultado: async () => {
        throw new Error("HTTP 404");
      },
    });
    expect(r).toMatchObject({ ok: false, status: 409, error: "sin_datos" });
  });
});

describe("porrasResultadoSimulado", () => {
  it("se activa con PORRAS_RESULTADO_SIMULADO y nunca en producción", () => {
    expect(porrasResultadoSimulado({})).toBe(false);
    expect(porrasResultadoSimulado({ PORRAS_RESULTADO_SIMULADO: "true" })).toBe(true);
    expect(
      porrasResultadoSimulado({ PORRAS_RESULTADO_SIMULADO: "true", VERCEL_ENV: "preview" }),
    ).toBe(true);
    expect(
      porrasResultadoSimulado({ PORRAS_RESULTADO_SIMULADO: "true", VERCEL_ENV: "production" }),
    ).toBe(false);
  });

  it("con el interruptor, las porras usan la simulación aunque la app lea la API oficial", async () => {
    const r = await getResultadoRealPorra("espana", {
      env: { LIVE_SOURCE: "api", PORRAS_RESULTADO_SIMULADO: "true" },
    });
    expect(r.modo).toBe("simulacion");
    expect(r.porcEscrutado).toBe(100);
    expect(Object.values(r.porOpcion).reduce((s, n) => s + n, 0)).toBe(350);

    const parcial = await getResultadoRealPorra("catalunya", {
      env: { PORRAS_RESULTADO_SIMULADO: "1", PORRAS_RESULTADO_SIMULADO_PCT: "40" },
    });
    expect(parcial.modo).toBe("simulacion");
    expect(parcial.porcEscrutado).toBeLessThan(100);
  });

  it("en producción el interruptor se ignora y se lee la fuente oficial", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("sin red en el test");
    });
    await expect(
      getResultadoRealPorra("espana", {
        env: { PORRAS_RESULTADO_SIMULADO: "true", VERCEL_ENV: "production", LIVE_SOURCE: "api" },
        client: { fetchImpl } as never,
      }),
    ).rejects.toThrow();
  });
});
