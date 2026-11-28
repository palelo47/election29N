import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_OFFICIAL_USER_AGENT,
  FALLBACK_OFFICIAL_USER_AGENT,
  fetchWebConfig,
} from "./official-client";

function capturingFetch(status = 500) {
  const calls: RequestInit[] = [];
  const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    calls.push(init ?? {});
    return new Response("no importa", { status });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

describe("cliente de la fuente oficial", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("envía un User-Agent de navegador: el CloudFront oficial da 403 al de Node", async () => {
    const { calls, fetchImpl } = capturingFetch();
    await expect(fetchWebConfig({ fetchImpl })).rejects.toThrow("HTTP 500");
    const headers = calls[0]?.headers as Record<string, string>;
    expect(headers["User-Agent"]).toBe(DEFAULT_OFFICIAL_USER_AGENT);
    expect(headers["User-Agent"]).toMatch(/^Mozilla\/5\.0 /);
  });

  it("permite cambiar el User-Agent con OFFICIAL_API_USER_AGENT", async () => {
    vi.stubEnv("OFFICIAL_API_USER_AGENT", "Mozilla/5.0 (prueba)");
    const { calls, fetchImpl } = capturingFetch();
    await expect(fetchWebConfig({ fetchImpl })).rejects.toThrow();
    expect((calls[0]?.headers as Record<string, string>)["User-Agent"]).toBe(
      "Mozilla/5.0 (prueba)",
    );
  });

  it("si da 403, reintenta una sola vez con el User-Agent de Chrome", async () => {
    const { calls, fetchImpl } = capturingFetch(403);
    await expect(fetchWebConfig({ fetchImpl })).rejects.toThrow("HTTP 403");
    expect(calls.map((c) => (c.headers as Record<string, string>)["User-Agent"])).toEqual([
      DEFAULT_OFFICIAL_USER_AGENT,
      FALLBACK_OFFICIAL_USER_AGENT,
    ]);
  });

  it("no reintenta con otros errores", async () => {
    const { calls, fetchImpl } = capturingFetch(503);
    await expect(fetchWebConfig({ fetchImpl })).rejects.toThrow("HTTP 503");
    expect(calls).toHaveLength(1);
  });
});
