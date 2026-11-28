import { describe, expect, it } from "vitest";
import { isMockDataEnabled } from "./mock-mode";
import {
  buildMockEnv,
  DEFAULT_MOCK_ADMIN_CODE,
  DEFAULT_MOCK_POLL_MS,
  DEFAULT_MOCK_SPEED,
  parseMockArgs,
} from "../../scripts/dev-mock.mjs";

describe("isMockDataEnabled", () => {
  it("returns true for truthy ELECTION_MOCK_DATA values", () => {
    expect(isMockDataEnabled({ ELECTION_MOCK_DATA: "true" })).toBe(true);
    expect(isMockDataEnabled({ ELECTION_MOCK_DATA: "1" })).toBe(true);
    expect(isMockDataEnabled({ ELECTION_MOCK_DATA: "yes" })).toBe(true);
  });

  it("returns false when unset or false", () => {
    expect(isMockDataEnabled({})).toBe(false);
    expect(isMockDataEnabled({ ELECTION_MOCK_DATA: "false" })).toBe(false);
  });
});

describe("dev-mock script helpers", () => {
  it("parses port, speed, poll-ms, prod and extra args", () => {
    const parsed = parseMockArgs([
      "--port",
      "3105",
      "--speed=240",
      "--poll-ms",
      "1000",
      "--prod",
      "--skip-build",
      "--turbo",
    ]);

    expect(parsed).toEqual({
      prod: true,
      skipBuild: true,
      help: false,
      port: "3105",
      speed: "240",
      pollMs: "1000",
      extraArgs: ["--turbo"],
    });
  });

  it("forces simulation and local memory storage without touching external Redis", () => {
    const env = buildMockEnv({
      LIVE_SOURCE: "api",
      ELECTION_SIMULATION: "false",
      KV_REST_API_URL: "https://example.upstash.io",
      KV_REST_API_TOKEN: "secret-token",
    });

    expect(env.ELECTION_MOCK_DATA).toBe("true");
    expect(env.LIVE_SOURCE).toBe("simulacion");
    expect(env.ELECTION_SIMULATION).toBe("true");
    expect(env.SIMULATION_SPEED).toBe(DEFAULT_MOCK_SPEED);
    expect(env.SIMULATION_POLL_MS).toBe(DEFAULT_MOCK_POLL_MS);
    expect(env.KV_REST_API_URL).toBe("");
    expect(env.KV_REST_API_TOKEN).toBe("");
    expect(env.PORRAS_ADMIN_CODE).toBe(DEFAULT_MOCK_ADMIN_CODE);
  });

  it("preserves explicit PORRAS_ADMIN_CODE and overrides speed/pollMs", () => {
    const env = buildMockEnv(
      { PORRAS_ADMIN_CODE: "custom-code-123" },
      { speed: "300", pollMs: "1500" },
    );

    expect(env.PORRAS_ADMIN_CODE).toBe("custom-code-123");
    expect(env.SIMULATION_SPEED).toBe("300");
    expect(env.SIMULATION_POLL_MS).toBe("1500");
  });
});
