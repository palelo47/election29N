import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearCatalogCacheForTest,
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

describe("live ingestion service & error fallback", () => {
  beforeEach(() => {
    clearCatalogCacheForTest();
  });

  it("sirve el último dato bueno con stale=true cuando la fuente oficial devuelve 403 o formato corrupto", async () => {
    const store = new MemoryLiveStore();
    const env = { ELECTION_SIMULATION: "false" };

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

    // 1. Primera lectura correcta: se guarda como último dato bueno
    const first = await getResumenEnDirecto("congreso", {
      store,
      env,
      client: { fetchImpl: okFetch },
    });
    expect(first.stale).toBe(false);
    expect(first.circunscripciones).toHaveLength(52);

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
