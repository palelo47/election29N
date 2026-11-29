import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createPorraAdmin, updatePorraAdmin } from "./admin-service";
import { getClasificacionPorraPublica } from "./clasificacion-publica";
import { finalizarPorraAdmin } from "./clasificacion-service";
import { MemoryPorrasKv } from "./redis";
import type { ResultadoRealPorra } from "./resultado-real";
import { CLAVES_PORRAS, type Participacion } from "./types";

const REAL: ResultadoRealPorra = {
  tipo: "espana",
  porOpcion: { pp: 130, psoe: 110, vox: 50, fa: 25, regionalistas: 35 },
  porcEscrutado: 62.5,
  hayDatos: true,
  actualizadoEn: "2026-11-29T21:00:00.000Z",
  modo: "directo",
  stale: false,
};

const ANTES_DEL_CIERRE = Date.parse("2026-11-29T18:00:00.000Z");
const DESPUES_DEL_CIERRE = Date.parse("2026-11-29T21:30:00.000Z");

async function porraConApuestas(kv: MemoryPorrasKv) {
  const creada = await createPorraAdmin(
    { nombre: "Oficina", tipo: "espana" },
    { kv, nowMs: () => ANTES_DEL_CIERRE },
  );
  if (!creada.ok) throw new Error("no creada");
  const id = creada.porra.id;
  const apuestas: Array<[string, Record<string, number>, string]> = [
    ["Ana", { pp: 140, psoe: 100, vox: 45, fa: 30, regionalistas: 35 }, "Secreto de Ana"],
    ["Bea", { pp: 120, psoe: 120, vox: 60, fa: 20, regionalistas: 30 }, ""],
  ];
  const campos: Record<string, string> = {};
  for (const [nombre, escanos, nota] of apuestas) {
    const p: Participacion = {
      id: randomUUID(),
      porraId: id,
      nombre,
      nota,
      escanos,
      respuestas: {},
      creadaEn: "2026-11-29T10:00:00.000Z",
    };
    campos[p.id] = JSON.stringify(p);
  }
  await kv.hset(CLAVES_PORRAS.participaciones(id), campos);
  return id;
}

const deps = (kv: MemoryPorrasKv, nowMs: number) => ({
  kv,
  nowMs: () => nowMs,
  obtenerResultado: async () => REAL,
});

describe("getClasificacionPorraPublica", () => {
  it("null si la porra no existe o el id no es válido", async () => {
    const kv = new MemoryPorrasKv();
    expect(await getClasificacionPorraPublica(randomUUID(), deps(kv, ANTES_DEL_CIERRE))).toBe(null);
    expect(await getClasificacionPorraPublica("no-es-uuid", deps(kv, ANTES_DEL_CIERRE))).toBe(null);
  });

  it("con la porra abierta no enseña apuestas ni nombres, solo cuándo se publica", async () => {
    const kv = new MemoryPorrasKv();
    const id = await porraConApuestas(kv);
    const publica = await getClasificacionPorraPublica(id, deps(kv, ANTES_DEL_CIERRE));
    expect(publica).toEqual({
      estado: "abierta",
      porra: { nombre: "Oficina", tipo: "espana", cierre: "2026-11-29T19:00:00.000Z" },
      participantes: 2,
    });
    expect(JSON.stringify(publica)).not.toContain("Ana");
  });

  it("tras el cierre enseña la clasificación sin notas ni ids internos", async () => {
    const kv = new MemoryPorrasKv();
    const id = await porraConApuestas(kv);
    const publica = await getClasificacionPorraPublica(id, deps(kv, DESPUES_DEL_CIERRE));
    if (publica?.estado !== "visible") throw new Error("debería ser visible");
    const filas = publica.datos.clasificacion!.filas;
    expect(filas.map((f) => f.nombre).sort()).toEqual(["Ana", "Bea"]);
    expect(filas.map((f) => f.participacionId)).toEqual(["p1", "p2"]);
    expect(filas.every((f) => f.nota === "")).toBe(true);
    expect(JSON.stringify(publica)).not.toContain("Secreto de Ana");
    expect(publica.datos.fuente).toBe("directo");
  });

  it("cerrada a mano antes de la hora: ya es visible", async () => {
    const kv = new MemoryPorrasKv();
    const id = await porraConApuestas(kv);
    await updatePorraAdmin(id, { cerradaManualmente: true }, { kv, nowMs: () => ANTES_DEL_CIERRE });
    const publica = await getClasificacionPorraPublica(id, deps(kv, ANTES_DEL_CIERRE));
    expect(publica?.estado).toBe("visible");
  });

  it("finalizada: la foto final, también sin notas", async () => {
    const kv = new MemoryPorrasKv();
    const id = await porraConApuestas(kv);
    await finalizarPorraAdmin(id, deps(kv, DESPUES_DEL_CIERRE));
    const publica = await getClasificacionPorraPublica(id, deps(kv, DESPUES_DEL_CIERRE));
    if (publica?.estado !== "visible") throw new Error("debería ser visible");
    expect(publica.datos.fuente).toBe("final");
    expect(JSON.stringify(publica)).not.toContain("Secreto de Ana");
  });
});
