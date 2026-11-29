import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearCatalogCacheForTest,
  clearWafTokenMemoForTest,
  DATO_FRESCO_MS,
  esDatoFresco,
  getEstadoEnDirecto,
  getResumenEnDirecto,
  MemoryLiveStore,
  SourceFetchError,
  SourceValidationError,
} from "@/lib/sources";

function readSampleText(filename: string): string {
  return readFileSync(path.join(process.cwd(), "data", "samples", "29n", filename), "utf8");
}

function jsonResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const okFetch: typeof fetch = async (input) => {
  const url = String(input);
  if (url.includes("getPartidosColorAgrup")) {
    return jsonResponse(readSampleText("getPartidosColorAgrup.json"));
  }
  if (url.includes("getScopeData")) {
    return jsonResponse(readSampleText("getScopeData-espana-noche-provincias.json"));
  }
  if (url.includes("getConfig")) {
    return jsonResponse(readSampleText("web-getConfig.json"));
  }
  return new Response("Not Found", { status: 404 });
};

/** Hace que el resumen guardado parezca escrito hace `ms`. */
async function envejecer(store: MemoryLiveStore, ms: number): Promise<void> {
  const r = await store.getResumen("congreso");
  if (!r) throw new Error("sin resumen guardado");
  const viejo = new Date(Date.now() - ms).toISOString();
  await store.setResumen("congreso", { ...r, nacional: { ...r.nacional, actualizadoEn: viejo } });
}

describe("live ingestion service & error fallback", () => {
  beforeEach(() => {
    clearCatalogCacheForTest();
    clearWafTokenMemoForTest();
  });

  it("desafío AWS WAF (202 vacío): error claro; con el token de Redis manda la cookie y lee bien", async () => {
    const store = new MemoryLiveStore();
    const env = { ELECTION_SIMULATION: "false", LIVE_RESPALDO_RTVE: "false" };
    const cookies: Array<string | null> = [];
    const wafFetch: typeof fetch = async (input, init) => {
      const cookie = new Headers(init?.headers).get("Cookie");
      cookies.push(cookie);
      if (cookie !== "aws-waf-token=tok-123") {
        return new Response(null, { status: 202, headers: { "x-amzn-waf-action": "challenge" } });
      }
      return okFetch(input, init);
    };

    await expect(
      getResumenEnDirecto("congreso", { store, env, client: { fetchImpl: wafFetch } }),
    ).rejects.toThrow("AWS WAF");

    store.setWafTokenForTest("tok-123");
    clearWafTokenMemoForTest();
    const r = await getResumenEnDirecto("congreso", {
      store,
      env,
      client: { fetchImpl: wafFetch },
    });
    expect(r.stale).toBe(false);
    expect(r.circunscripciones).toHaveLength(52);
    expect(cookies.at(-1)).toBe("aws-waf-token=tok-123");
  });

  it("sirve el último dato bueno con stale=true cuando la fuente oficial devuelve 403 o formato corrupto", async () => {
    const store = new MemoryLiveStore();
    const env = { ELECTION_SIMULATION: "false" };

    // 1. Primera lectura correcta: se guarda como último dato bueno
    const first = await getResumenEnDirecto("congreso", {
      store,
      env,
      client: { fetchImpl: okFetch },
    });
    expect(first.stale).toBe(false);
    expect(first.circunscripciones).toHaveLength(52);

    // El dato guardado ya tiene 10 minutos: nadie lo mantiene al día
    await envejecer(store, 10 * 60_000);

    // 2. La fuente cae con 403: devuelve el último dato bueno con stale=true
    const forbiddenFetch: typeof fetch = async () => new Response("Forbidden", { status: 403 });
    const fallback403 = await getResumenEnDirecto("congreso", {
      store,
      env,
      client: { fetchImpl: forbiddenFetch },
    });
    expect(fallback403.stale).toBe(true);
    expect(fallback403.error).toContain("403");
    expect(fallback403.circunscripciones).toHaveLength(52);

    // 3. La fuente devuelve un esquema inesperado: también cae al último dato bueno
    const corruptFetch: typeof fetch = async () => jsonResponse(JSON.stringify({ broken: 123 }));
    const fallbackCorrupt = await getResumenEnDirecto("congreso", {
      store,
      env,
      client: { fetchImpl: corruptFetch },
    });
    expect(fallbackCorrupt.stale).toBe(true);
    expect(fallbackCorrupt.error).toContain("formato inesperado");
  });

  it("si otro ingestor (Plan B) mantiene el almacén al día, sirve su dato como bueno y no pisa live:meta", async () => {
    const store = new MemoryLiveStore();
    const env = { ELECTION_SIMULATION: "false" };
    // El PC escribe el resumen con LIVE_INGEST_ORIGIN=pc
    const pc = await getResumenEnDirecto("congreso", {
      store,
      env: { ...env, LIVE_INGEST_ORIGIN: "pc" },
      client: { fetchImpl: okFetch },
    });
    expect(pc.stale).toBe(false);
    expect((await store.getMeta())?.origen).toBe("pc");

    // Vercel no llega a la fuente (403): sirve el dato del PC como bueno
    const forbiddenFetch: typeof fetch = async () => new Response("Forbidden", { status: 403 });
    const servido = await getResumenEnDirecto("congreso", {
      store,
      env,
      client: { fetchImpl: forbiddenFetch },
    });
    expect(servido.stale).toBe(false);
    expect(servido.error).toBeUndefined();
    expect(servido.circunscripciones).toHaveLength(52);
    expect(await store.getMeta()).toMatchObject({ origen: "pc", error: null });

    // Y /api/live/estado sigue abierto y sin aviso de desactualizado aunque getConfig falle
    const estado = await getEstadoEnDirecto({ store, env, client: { fetchImpl: forbiddenFetch } });
    expect(estado).toMatchObject({ abierto: true, stale: false, modo: "directo" });
    expect(estado.error).toBeUndefined();
  });

  it("si getConfig falla y hay resultados guardados antiguos, sigue abierto pero marcado desactualizado", async () => {
    const store = new MemoryLiveStore();
    const env = { ELECTION_SIMULATION: "false" };
    await getResumenEnDirecto("congreso", { store, env, client: { fetchImpl: okFetch } });
    await envejecer(store, 10 * 60_000);
    const forbiddenFetch: typeof fetch = async () => new Response("Forbidden", { status: 403 });
    await getResumenEnDirecto("congreso", { store, env, client: { fetchImpl: forbiddenFetch } });

    const estado = await getEstadoEnDirecto({ store, env, client: { fetchImpl: forbiddenFetch } });
    expect(estado.abierto).toBe(true);
    expect(estado.stale).toBe(true);
    expect(estado.error).toContain("403");

    // Sin nada guardado, no hay nada que enseñar
    const vacio = await getEstadoEnDirecto({
      store: new MemoryLiveStore(),
      env,
      client: { fetchImpl: forbiddenFetch },
    });
    expect(vacio).toMatchObject({ abierto: false, stale: true });
  });

  it("esDatoFresco: menos de DATO_FRESCO_MS, sin fechas del futuro lejano ni inválidas", () => {
    const ahora = Date.parse("2026-11-29T21:00:00.000Z");
    expect(esDatoFresco("2026-11-29T20:59:00.000Z", ahora)).toBe(true);
    expect(esDatoFresco(new Date(ahora - DATO_FRESCO_MS).toISOString(), ahora)).toBe(false);
    expect(esDatoFresco("2026-11-29T22:00:00.000Z", ahora)).toBe(false);
    expect(esDatoFresco("no es fecha", ahora)).toBe(false);
    expect(esDatoFresco(null, ahora)).toBe(false);
  });

  it("propaga el error tipado cuando falla la fuente y aún no existe último dato bueno", async () => {
    const store = new MemoryLiveStore();
    const env = { ELECTION_SIMULATION: "false" };

    await expect(
      getResumenEnDirecto("congreso", {
        store,
        env,
        client: {
          fetchImpl: async () => new Response("Service Unavailable", { status: 503 }),
        },
      }),
    ).rejects.toBeInstanceOf(SourceFetchError);

    clearCatalogCacheForTest();
    await expect(
      getResumenEnDirecto("congreso", {
        store,
        env,
        client: {
          fetchImpl: async () => jsonResponse(JSON.stringify({ wrong: true })),
        },
      }),
    ).rejects.toBeInstanceOf(SourceValidationError);
  });

  it("usa el modo simulación cuando ELECTION_SIMULATION=true sin llamar a la red", async () => {
    const env = {
      ELECTION_SIMULATION: "true",
      SIMULATION_SPEED: "120",
    };

    const failFetch: typeof fetch = async () => {
      throw new Error("La red no debe llamarse en modo simulación");
    };

    const estado = await getEstadoEnDirecto({
      env,
      client: { fetchImpl: failFetch },
      simulation: { progressPct: 35 },
    });
    expect(estado.modo).toBe("simulacion");
    expect(estado.abierto).toBe(true);
    expect(estado.porcEscrutado).toBe(35);

    const resumen = await getResumenEnDirecto("congreso", {
      env,
      client: { fetchImpl: failFetch },
      simulation: { progressPct: 100 },
    });
    expect(resumen.modo).toBe("simulacion");
    expect(resumen.nacional.porcEscrutado).toBe(100);
    expect(resumen.nacional.partidos.reduce((s, p) => s + p.escanos, 0)).toBe(350);
  });
});
