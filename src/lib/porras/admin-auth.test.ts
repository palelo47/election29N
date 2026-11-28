import { describe, expect, it } from "vitest";
import {
  ADMIN_CODE_REDIS_KEY,
  ADMIN_COOKIE_NAME,
  ADMIN_LOGIN_MAX_ATTEMPTS,
  ADMIN_SESSION_TTL_SECONDS,
  authenticateAdminLogin,
  buildAdminSessionCookie,
  buildClearAdminCookie,
  createSessionToken,
  generateAdminCode,
  hashAdminCode,
  loadOrBootstrapAdminCode,
  requireAdmin,
  setAdminCodeInStore,
  verifyAdminCodeHash,
  verifySessionToken,
} from "@/lib/porras/admin-auth";
import { MemoryPorrasKv } from "@/lib/porras/redis";

describe("porras admin-auth (PR-02)", () => {
  it("almacena únicamente el hash scrypt con sal aleatoria en Redis, nunca el código en claro", async () => {
    const kv = new MemoryPorrasKv();
    const secretCode = generateAdminCode();

    const recordA = hashAdminCode(secretCode);
    const recordB = hashAdminCode(secretCode);
    expect(recordA.saltHex).not.toBe(recordB.saltHex);
    expect(recordA.hashHex).not.toBe(recordB.hashHex);
    expect(verifyAdminCodeHash(secretCode, recordA)).toBe(true);
    expect(verifyAdminCodeHash("codigo-incorrecto", recordA)).toBe(false);

    await setAdminCodeInStore(secretCode, { kv });
    const rawInRedis = await kv.get(ADMIN_CODE_REDIS_KEY);
    expect(rawInRedis).not.toBeNull();
    expect(rawInRedis).not.toContain(secretCode);
  });

  it("inicializa el hash desde PORRAS_ADMIN_CODE y después verifica desde Redis aunque se borre la env", async () => {
    const kv = new MemoryPorrasKv();
    const code = "admin-29N-unico-seguro";

    const bootstrapped = await loadOrBootstrapAdminCode({
      kv,
      env: { PORRAS_ADMIN_CODE: code },
    });
    expect(bootstrapped).not.toBeNull();

    // Sin PORRAS_ADMIN_CODE en el entorno, sigue autenticando contra el hash en Redis
    const login = await authenticateAdminLogin(code, "203.0.113.10", { kv, env: {} });
    expect(login.ok).toBe(true);
  });

  it("requireAdmin devuelve 401 sin cookie o con cookie manipulada/caducada, y permite sesión válida", async () => {
    let now = 1_764_300_000_000;
    const kv = new MemoryPorrasKv(() => now);
    const env = { PORRAS_SESSION_SECRET: "test-session-secret-0123456789" };
    const code = "codigo-admin-valido-123";
    const record = await setAdminCodeInStore(code, { kv, env, nowMs: () => now });

    // Sin cookie -> 401
    const noCookie = await requireAdmin(new Request("http://localhost/api/porras/admin/porras"), {
      kv,
      env,
      nowMs: () => now,
    });
    expect(noCookie.ok).toBe(false);
    if (!noCookie.ok) expect(noCookie.response.status).toBe(401);

    // Cookie válida -> ok
    const { token } = createSessionToken(record, { env, nowMs: () => now });
    const validReq = new Request("http://localhost/api/porras/admin/porras", {
      headers: { cookie: `${ADMIN_COOKIE_NAME}=${token}` },
    });
    const okRes = await requireAdmin(validReq, { kv, env, nowMs: () => now });
    expect(okRes.ok).toBe(true);

    // Cookie manipulada -> 401
    const tamperedReq = new Request("http://localhost/api/porras/admin/porras", {
      headers: { cookie: `${ADMIN_COOKIE_NAME}=${token.slice(0, -4)}aaaa` },
    });
    const tamperedRes = await requireAdmin(tamperedReq, { kv, env, nowMs: () => now });
    expect(tamperedRes.ok).toBe(false);
    if (!tamperedRes.ok) expect(tamperedRes.response.status).toBe(401);

    // Cookie caducada -> 401
    now += (ADMIN_SESSION_TTL_SECONDS + 10) * 1_000;
    const expiredRes = await requireAdmin(validReq, { kv, env, nowMs: () => now });
    expect(expiredRes.ok).toBe(false);
    if (!expiredRes.ok) expect(expiredRes.response.status).toBe(401);
  });

  it("rotar el código de admin invalida automáticamente las sesiones emitidas antes", async () => {
    const kv = new MemoryPorrasKv();
    const env = { PORRAS_SESSION_SECRET: "test-session-secret" };
    const oldRecord = await setAdminCodeInStore("codigo-viejo-12345", { kv, env });
    const { token } = createSessionToken(oldRecord, { env });

    expect(verifySessionToken(token, oldRecord, { env })).not.toBeNull();

    const newRecord = await setAdminCodeInStore("codigo-nuevo-67890", { kv, env });
    expect(verifySessionToken(token, newRecord, { env })).toBeNull();

    const req = new Request("http://localhost/api/porras/admin/porras", {
      headers: { cookie: `${ADMIN_COOKIE_NAME}=${token}` },
    });
    const guarded = await requireAdmin(req, { kv, env });
    expect(guarded.ok).toBe(false);
  });

  it("limita intentos fallidos por IP (429) y reinicia el contador al hacer login correcto", async () => {
    const kv = new MemoryPorrasKv();
    const env = { PORRAS_SESSION_SECRET: "test-session-secret" };
    const code = "clave-admin-correcta-29N";
    await setAdminCodeInStore(code, { kv, env });

    const ip = "198.51.100.42";
    for (let i = 1; i < ADMIN_LOGIN_MAX_ATTEMPTS; i++) {
      const res = await authenticateAdminLogin("malo", ip, { kv, env });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.status).toBe(401);
    }

    // Al llegar al máximo -> 429 con Retry-After
    const blocked = await authenticateAdminLogin("malo", ip, { kv, env });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.status).toBe(429);
      expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    }

    // Incluso con el código correcto, la IP bloqueada sigue en 429
    const stillBlocked = await authenticateAdminLogin(code, ip, { kv, env });
    expect(stillBlocked.ok).toBe(false);
    if (!stillBlocked.ok) expect(stillBlocked.status).toBe(429);

    // Otra IP no está afectada y resetea su propio contador al acertar
    const otherIp = "198.51.100.99";
    await authenticateAdminLogin("malo", otherIp, { kv, env });
    const okLogin = await authenticateAdminLogin(code, otherIp, { kv, env });
    expect(okLogin.ok).toBe(true);
  });

  it("construye cookies HttpOnly, SameSite=Lax y Secure en producción", () => {
    const prodCookie = buildAdminSessionCookie("tok.sig", { NODE_ENV: "production" });
    expect(prodCookie.httpOnly).toBe(true);
    expect(prodCookie.sameSite).toBe("lax");
    expect(prodCookie.secure).toBe(true);
    expect(prodCookie.maxAge).toBe(ADMIN_SESSION_TTL_SECONDS);

    const clearCookie = buildClearAdminCookie({ NODE_ENV: "development" });
    expect(clearCookie.httpOnly).toBe(true);
    expect(clearCookie.maxAge).toBe(0);
    expect(clearCookie.secure).toBe(false);
  });
});
