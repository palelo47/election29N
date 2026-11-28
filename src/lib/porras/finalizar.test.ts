import { describe, expect, it, vi } from "vitest";
import {
  deletePorraAdmin,
  createPorraAdmin,
  listPorrasAdmin,
  updatePorraAdmin,
} from "./admin-service";
import { finalizarPorraAdmin, getClasificacionPorraAdmin } from "./clasificacion-service";
import { submitPublicParticipacion } from "./public-service";
import { MemoryPorrasKv } from "./redis";
import type { ResultadoRealPorra } from "./resultado-real";
import { CLAVES_PORRAS } from "./types";

const REAL: ResultadoRealPorra = {
  tipo: "espana",
  porOpcion: { pp: 130, psoe: 110, vox: 50, fa: 25, regionalistas: 35 },
  porcEscrutado: 97.3,
  hayDatos: true,
  actualizadoEn: "2026-11-29T23:50:00.000Z",
  modo: "directo",
  stale: false,
};

const AHORA = Date.parse("2026-11-29T23:55:00.000Z");

async function preparar() {
  const kv = new MemoryPorrasKv(() => AHORA);
  const creada = await createPorraAdmin(
    { nombre: "Oficina", tipo: "espana", cierre: "2026-12-31T00:00:00.000Z" },
    { kv, nowMs: () => AHORA },
  );
  if (!creada.ok) throw new Error("no creada");
  const id = creada.porra.id;
  const envio = await submitPublicParticipacion(
    id,
    JSON.stringify({
      nombre: "Ana",
      nota: "",
      escanos: { pp: 140, psoe: 100, vox: 45, fa: 30, regionalistas: 35 },
    }),
    "1.1.1.1",
    { kv, nowMs: () => AHORA },
  );
  expect(envio.ok).toBe(true);
  return { kv, id };
}

describe("finalizarPorraAdmin (PR-12)", () => {
  it("guarda la foto, cierra la porra y la clasificación pasa a ser la final", async () => {
    const { kv, id } = await preparar();
    const r = await finalizarPorraAdmin(id, {
      kv,
      nowMs: () => AHORA,
      obtenerResultado: async () => REAL,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.status).toBe(201);
    expect(r.final.finalizadaEn).toBe("2026-11-29T23:55:00.000Z");
    expect(r.final.resultado.porcEscrutado).toBe(97.3);
    expect(r.final.clasificacion.filas.map((f) => f.nombre)).toEqual(["Ana"]);
    expect(await kv.get(CLAVES_PORRAS.final(id))).not.toBeNull();

    const [resumen] = await listPorrasAdmin({ kv, nowMs: () => AHORA });
    expect(resumen).toMatchObject({ finalizada: true, abierta: false });

    const c = await getClasificacionPorraAdmin(id, {
      kv,
      obtenerResultado: async () => ({ ...REAL, porcEscrutado: 100 }),
    });
    expect(c!.fuente).toBe("final");
    expect(c!.resultado.porcEscrutado).toBe(97.3);
  });

  it("finalizar dos veces no cambia la foto", async () => {
    const { kv, id } = await preparar();
    await finalizarPorraAdmin(id, { kv, nowMs: () => AHORA, obtenerResultado: async () => REAL });
    const otra = vi.fn(async () => ({ ...REAL, porcEscrutado: 100 }));
    const r = await finalizarPorraAdmin(id, { kv, nowMs: () => AHORA + 1, obtenerResultado: otra });
    expect(r).toMatchObject({ ok: false, status: 409, error: "ya_finalizada" });
    if (r.ok || r.error !== "ya_finalizada") return;
    expect(r.final.resultado.porcEscrutado).toBe(97.3);
    expect(otra).not.toHaveBeenCalled();
  });

  it("sin datos de escrutinio no se finaliza ni se cierra", async () => {
    const { kv, id } = await preparar();
    const r = await finalizarPorraAdmin(id, {
      kv,
      nowMs: () => AHORA,
      obtenerResultado: async () => ({ ...REAL, hayDatos: false, porcEscrutado: 0 }),
    });
    expect(r).toMatchObject({ ok: false, status: 409, error: "sin_datos" });
    const [resumen] = await listPorrasAdmin({ kv, nowMs: () => AHORA });
    expect(resumen).toMatchObject({ finalizada: false, abierta: true });
  });

  it("404 si no existe", async () => {
    const kv = new MemoryPorrasKv();
    const r = await finalizarPorraAdmin("6f1c2f7e-1a2b-4c3d-8e9f-0a1b2c3d4e5f", {
      kv,
      obtenerResultado: async () => REAL,
    });
    expect(r).toMatchObject({ ok: false, status: 404 });
  });

  it("una porra finalizada no acepta participaciones ni se puede reabrir", async () => {
    const { kv, id } = await preparar();
    await finalizarPorraAdmin(id, { kv, nowMs: () => AHORA, obtenerResultado: async () => REAL });
    const envio = await submitPublicParticipacion(
      id,
      JSON.stringify({
        nombre: "Luis",
        nota: "",
        escanos: { pp: 350, psoe: 0, vox: 0, fa: 0, regionalistas: 0 },
      }),
      "2.2.2.2",
      { kv, nowMs: () => AHORA },
    );
    expect(envio).toMatchObject({ ok: false, code: "cerrada" });
    const reabrir = await updatePorraAdmin(id, { cerradaManualmente: false }, { kv });
    expect(reabrir).toMatchObject({ ok: false, status: 409 });
    const renombrar = await updatePorraAdmin(id, { nombre: "Oficina 2026" }, { kv });
    expect(renombrar).toMatchObject({ ok: true });
  });

  it("borrar la porra borra también la foto", async () => {
    const { kv, id } = await preparar();
    await finalizarPorraAdmin(id, { kv, nowMs: () => AHORA, obtenerResultado: async () => REAL });
    await deletePorraAdmin(id, { kv });
    expect(await kv.get(CLAVES_PORRAS.final(id))).toBeNull();
  });
});
