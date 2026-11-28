import { afterEach, describe, expect, it } from "vitest";
import { authenticateAdminLogin } from "./admin-auth";
import { deletePorraAdmin, getPorraDetalleAdmin, listPorrasAdmin } from "./admin-service";
import {
  MOCK_PORRA_IDS,
  MOCK_PORRAS_SEED,
  seedMockPorras,
  shouldSeedPorrasMock,
} from "./mock-seed";
import { getPublicPorra, submitPublicParticipacion } from "./public-service";
import { getPorrasKv, MemoryPorrasKv, resetPorrasKvForTest, UpstashPorrasKv } from "./redis";
import { participacionSchema, porraSchema } from "./schemas";
import { sumaEscanosPorra, TIPOS_PORRA } from "./types";

afterEach(() => {
  resetPorrasKvForTest();
});

describe("seed automático de datos mock para Porras (PR-06)", () => {
  it("todos los datos de seed cumplen los esquemas Zod y cuadran los escaños de su tipo", () => {
    expect(MOCK_PORRAS_SEED.length).toBeGreaterThanOrEqual(3);
    for (const item of MOCK_PORRAS_SEED) {
      expect(porraSchema.safeParse(item.porra).success).toBe(true);
      const totalEsperado = TIPOS_PORRA[item.porra.tipo].escanosTotales;
      for (const p of item.participaciones) {
        expect(participacionSchema.safeParse(p).success).toBe(true);
        expect(sumaEscanosPorra(item.porra.tipo, p.escanos)).toBe(totalEsperado);
      }
    }
  });

  it("puebla MemoryPorrasKv de forma idempotente cuando ELECTION_MOCK_DATA=true sin Redis", async () => {
    const env = { ELECTION_MOCK_DATA: "true", PORRAS_ADMIN_CODE: "mock-admin-29n" };
    expect(shouldSeedPorrasMock(env)).toBe(true);

    const kv = getPorrasKv(env);
    expect(kv).toBeInstanceOf(MemoryPorrasKv);

    // El admin puede iniciar sesión directamente con el código mock y ver las 3 porras
    const login = await authenticateAdminLogin("mock-admin-29n", "127.0.0.1", { kv, env });
    expect(login.ok).toBe(true);

    const nowMs = Date.parse("2026-11-28T12:00:00.000Z");
    const list = await listPorrasAdmin({ kv, env, nowMs: () => nowMs });
    expect(list).toHaveLength(3);

    const espana = list.find((p) => p.id === MOCK_PORRA_IDS.espanaAbierta);
    const catalunya = list.find((p) => p.id === MOCK_PORRA_IDS.catalunyaAbierta);
    const cerrada = list.find((p) => p.id === MOCK_PORRA_IDS.espanaCerrada);

    expect(espana).toMatchObject({ tipo: "espana", abierta: true, participantes: 6 });
    expect(catalunya).toMatchObject({ tipo: "catalunya", abierta: true, participantes: 3 });
    expect(cerrada).toMatchObject({ tipo: "espana", abierta: false, participantes: 2 });

    // Re-invocar seedMockPorras no duplica ni resucita borrados
    expect(await seedMockPorras(kv, env)).toBe(false);
    await deletePorraAdmin(MOCK_PORRA_IDS.espanaCerrada, { kv, env });
    expect(await seedMockPorras(kv, env)).toBe(false);
    expect(await listPorrasAdmin({ kv, env, nowMs: () => nowMs })).toHaveLength(2);
  });

  it("permite consultar y enviar nuevas participaciones en memoria en /porras/<uuid>", async () => {
    const env = { ELECTION_MOCK_DATA: "true" };
    const kv = getPorrasKv(env);
    const nowMs = Date.parse("2026-11-28T12:00:00.000Z");

    const pub = await getPublicPorra(MOCK_PORRA_IDS.catalunyaAbierta, "127.0.0.1", {
      kv,
      env,
      nowMs: () => nowMs,
    });
    expect(pub.ok).toBe(true);
    if (pub.ok) {
      expect(pub.data.tipo).toBe("catalunya");
      expect(pub.data.aceptaParticipaciones).toBe(true);
    }

    const submit = await submitPublicParticipacion(
      MOCK_PORRA_IDS.catalunyaAbierta,
      JSON.stringify({
        nombre: "Núria",
        nota: "Desde modo local",
        escanos: { psc: 16, erc: 11, junts: 6, pp: 6, vox: 5, comuns: 4, otros: 0 },
      }),
      "127.0.0.1",
      { kv, env, nowMs: () => nowMs },
    );
    expect(submit).toEqual({ ok: true, status: 201 });

    const detalle = await getPorraDetalleAdmin(MOCK_PORRA_IDS.catalunyaAbierta, {
      kv,
      env,
      nowMs: () => nowMs,
    });
    expect(detalle?.participantes).toBe(4);
    expect(detalle?.participaciones.some((p) => p.nombre === "Núria")).toBe(true);
  });

  it("nunca ejecuta el seed si ELECTION_MOCK_DATA no está activo o si hay credenciales reales de Upstash Redis", async () => {
    // 1. Sin ELECTION_MOCK_DATA -> memoria vacía
    const envSinMock = {};
    expect(shouldSeedPorrasMock(envSinMock)).toBe(false);
    const kvVacio = getPorrasKv(envSinMock);
    expect(kvVacio).toBeInstanceOf(MemoryPorrasKv);
    expect(await listPorrasAdmin({ kv: kvVacio, env: envSinMock })).toHaveLength(0);

    resetPorrasKvForTest();

    // 2. Con credenciales reales de Upstash Redis -> nunca instancia MemoryPorrasKv ni ejecuta seed
    const envConRedis = {
      ELECTION_MOCK_DATA: "true",
      KV_REST_API_URL: "https://example.upstash.io",
      KV_REST_API_TOKEN: "secret-token",
    };
    expect(shouldSeedPorrasMock(envConRedis)).toBe(false);
    const kvUpstash = getPorrasKv(envConRedis);
    expect(kvUpstash).toBeInstanceOf(UpstashPorrasKv);
    expect(await seedMockPorras(kvUpstash, envConRedis)).toBe(false);
  });
});

describe("seed de porras: escenario de scoring con la simulación (PR-15)", () => {
  it("al 100 % Nuria clava el bloque e Iker y Sara comparten puesto", async () => {
    const { calcularClasificacion } = await import("./scoring");
    const { resultadoRealDesdeResumen } = await import("./resultado-real");
    const { simulateResumen } = await import("@/lib/sources");
    const real = resultadoRealDesdeResumen(
      "espana",
      simulateResumen("congreso", { progressPct: 100 }),
    );
    const espana = MOCK_PORRAS_SEED.find((s) => s.porra.id === MOCK_PORRA_IDS.espanaAbierta)!;
    const c = calcularClasificacion("espana", espana.participaciones, real.porOpcion);

    expect(c.derechaReal).toBe(169);
    expect(c.filas.find((f) => f.nombre === "Nuria")!.errorBloque).toBe(0);
    const iker = c.filas.find((f) => f.nombre === "Iker")!;
    const sara = c.filas.find((f) => f.nombre === "Sara")!;
    expect(iker.puesto).toBe(sara.puesto);
    expect(c.filas).toHaveLength(6);
  });
});
