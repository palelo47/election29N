import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildEstadoInterno, FREE_TIER_LIMITS } from "@/lib/observability";
import { MemoryLiveStore } from "@/lib/sources";

function readSampleText(filename: string): string {
  return readFileSync(path.join(process.cwd(), "data", "samples", "29n", filename), "utf8");
}

describe("buildEstadoInterno (IN-04)", () => {
  it("informa modo simulación, memoria local y umbrales del free tier", async () => {
    const store = new MemoryLiveStore();
    const estado = await buildEstadoInterno({
      store,
      env: { LIVE_SOURCE: "simulacion", VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "dev" },
      simulation: { progressPct: 40 },
    });

    expect(estado.salud).toBe("simulacion");
    expect(estado.datos.modo).toBe("simulacion");
    expect(estado.datos.origen).toBe("simulacion");
    expect(estado.datos.porcEscrutado).toBe(40);
    expect(estado.almacenamiento.tipo).toBe("memoria-local");
    expect(estado.almacenamiento.configurado).toBe(false);
    expect(estado.entorno.analyticsActivo).toBe(true);
    expect(estado.freeTier).toHaveLength(FREE_TIER_LIMITS.length);
  });

  it("reporta salud ok y detecta Upstash Redis cuando las credenciales están configuradas", async () => {
    const store = new MemoryLiveStore();
    const okFetch: typeof fetch = async () =>
      new Response(readSampleText("web-getConfig.json"), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });

    const estado = await buildEstadoInterno({
      store,
      env: {
        ELECTION_SIMULATION: "false",
        KV_REST_API_URL: "https://example.upstash.io",
        KV_REST_API_TOKEN: "test-token",
        VERCEL_ENV: "production",
        VERCEL_GIT_COMMIT_REF: "prod",
        VERCEL_GIT_COMMIT_SHA: "abcdef1234567890",
      },
      client: { fetchImpl: okFetch },
    });

    expect(estado.salud).toBe("ok");
    expect(estado.datos.stale).toBe(false);
    expect(estado.datos.error).toBeNull();
    expect(estado.almacenamiento.tipo).toBe("upstash-redis");
    expect(estado.almacenamiento.configurado).toBe(true);
    expect(estado.entorno.commitSha).toBe("abcdef1");
  });

  it("reporta salud degradado cuando la fuente oficial falla", async () => {
    const store = new MemoryLiveStore();
    const failFetch: typeof fetch = async () => new Response("Forbidden", { status: 403 });

    const estado = await buildEstadoInterno({
      store,
      env: { ELECTION_SIMULATION: "false" },
      client: { fetchImpl: failFetch },
    });

    expect(estado.salud).toBe("degradado");
    expect(estado.datos.stale).toBe(true);
    expect(estado.datos.error).toContain("403");
  });
});
