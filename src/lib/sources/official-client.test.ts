import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_OFFICIAL_USER_AGENT, fetchWebConfig } from "./official-client";

function capturingFetch() {
  const calls: RequestInit[] = [];
  const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    calls.push(init ?? {});
    return new Response("no importa", { status: 500 });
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
});
