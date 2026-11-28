import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPorraAdmin } from "./admin-service";
import {
  getClasificacionPorraAdmin,
  obtenerResultadoConMemo,
  resetMemoResultadoForTest,
} from "./clasificacion-service";
import { MemoryPorrasKv } from "./redis";
import type { ResultadoRealPorra } from "./resultado-real";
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
