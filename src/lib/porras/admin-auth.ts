import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getPorrasKv, type PorrasKv } from "./redis";

export const ADMIN_COOKIE_NAME = "e29n_porras_admin";
export const ADMIN_CODE_REDIS_KEY = "porras:admin:code";
export const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 horas
export const ADMIN_LOGIN_MAX_ATTEMPTS = 5;
export const ADMIN_LOGIN_WINDOW_SECONDS = 15 * 60; // 15 minutos
export const MIN_ADMIN_CODE_LENGTH = 8;

const SCRYPT_KEYLEN = 64;
const SCRYPT_PARAMS = { N: 16_384, r: 8, p: 1 } as const;

const adminCodeRecordSchema = z.object({
  version: z.literal(1),
  algo: z.literal("scrypt"),
  saltHex: z.string().regex(/^[a-f0-9]{32}$/),
  hashHex: z.string().regex(/^[a-f0-9]{128}$/),
  createdAt: z.string(),
});

export type AdminCodeRecord = z.infer<typeof adminCodeRecordSchema>;

const sessionPayloadSchema = z.object({
  sub: z.literal("admin"),
  iat: z.number().int(),
  exp: z.number().int(),
  jti: z.string().min(8),
  keyId: z.string().length(16),
});

export type AdminSession = z.infer<typeof sessionPayloadSchema>;

export interface AdminAuthDeps {
  kv?: PorrasKv;
  env?: Record<string, string | undefined>;
  nowMs?: () => number;
}

/** Genera un código de administrador de alta entropía (~192 bits en base64url). */
export function generateAdminCode(): string {
  return randomBytes(24).toString("base64url");
}

/** Calcula el hash criptográfico con sal aleatoria (scrypt) de un código de admin. */
export function hashAdminCode(
  code: string,
  nowIso: string = new Date().toISOString(),
): AdminCodeRecord {
  const normalized = code.trim();
  if (normalized.length < MIN_ADMIN_CODE_LENGTH) {
    throw new Error(
      `El código de administrador debe tener al menos ${MIN_ADMIN_CODE_LENGTH} caracteres.`,
    );
  }
  const salt = randomBytes(16);
  const derived = scryptSync(normalized, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS);
  return {
    version: 1,
    algo: "scrypt",
    saltHex: salt.toString("hex"),
    hashHex: derived.toString("hex"),
    createdAt: nowIso,
  };
}

/** Verifica un código de admin contra el hash almacenado usando comparación en tiempo constante. */
export function verifyAdminCodeHash(code: string, record: AdminCodeRecord): boolean {
  const normalized = code.trim();
  if (!normalized) return false;
  const salt = Buffer.from(record.saltHex, "hex");
  const expected = Buffer.from(record.hashHex, "hex");
  const candidate = scryptSync(normalized, salt, expected.length, SCRYPT_PARAMS);
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

function deriveKeyId(record: AdminCodeRecord): string {
  return record.hashHex.slice(0, 16);
}

function resolveSigningSecret(
  env: Record<string, string | undefined>,
  record: AdminCodeRecord,
): Buffer {
  const explicit = env.PORRAS_SESSION_SECRET?.trim();
  const seed = explicit || env.KV_REST_API_TOKEN?.trim() || env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (seed) {
    return createHmac("sha256", seed)
      .update(`e29n-porras-admin-session:${record.saltHex}`)
      .digest();
  }
  // Fallback determinista para desarrollo local sin Redis ni PORRAS_SESSION_SECRET
  return createHash("sha256")
    .update(`e29n-local-session:${record.saltHex}:${record.hashHex}`)
    .digest();
}

/** Lee el hash del código de admin desde Upstash Redis (o lo inicializa desde `PORRAS_ADMIN_CODE`). */
export async function loadOrBootstrapAdminCode(
  deps: AdminAuthDeps = {},
): Promise<AdminCodeRecord | null> {
  const kv = deps.kv ?? getPorrasKv(deps.env);
  const env = deps.env ?? process.env;

  const stored = await kv.get(ADMIN_CODE_REDIS_KEY);
  if (stored) {
    try {
      const parsed = adminCodeRecordSchema.safeParse(JSON.parse(stored));
      if (parsed.success) return parsed.data;
    } catch {
      return null;
    }
    return null;
  }

  const bootstrapCode = env.PORRAS_ADMIN_CODE?.trim();
  if (!bootstrapCode) return null;

  const nowIso = new Date((deps.nowMs ?? Date.now)()).toISOString();
  const record = hashAdminCode(bootstrapCode, nowIso);
  await kv.set(ADMIN_CODE_REDIS_KEY, JSON.stringify(record));
  return record;
}

/** Almacena o rota el código de admin en Upstash Redis (guardando únicamente su hash con sal). */
export async function setAdminCodeInStore(
  code: string,
  deps: AdminAuthDeps = {},
): Promise<AdminCodeRecord> {
  const kv = deps.kv ?? getPorrasKv(deps.env);
  const nowIso = new Date((deps.nowMs ?? Date.now)()).toISOString();
  const record = hashAdminCode(code, nowIso);
  await kv.set(ADMIN_CODE_REDIS_KEY, JSON.stringify(record));
  return record;
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function signToken(payloadB64: string, secret: Buffer): string {
  return createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export function createSessionToken(
  record: AdminCodeRecord,
  deps: Pick<AdminAuthDeps, "env" | "nowMs"> = {},
): { token: string; session: AdminSession } {
  const env = deps.env ?? process.env;
  const nowSec = Math.floor((deps.nowMs ?? Date.now)() / 1_000);
  const session: AdminSession = {
    sub: "admin",
    iat: nowSec,
    exp: nowSec + ADMIN_SESSION_TTL_SECONDS,
    jti: randomBytes(12).toString("hex"),
    keyId: deriveKeyId(record),
  };
  const payloadB64 = toBase64Url(JSON.stringify(session));
  const sig = signToken(payloadB64, resolveSigningSecret(env, record));
  return { token: `${payloadB64}.${sig}`, session };
}

export function verifySessionToken(
  token: string,
  record: AdminCodeRecord,
  deps: Pick<AdminAuthDeps, "env" | "nowMs"> = {},
): AdminSession | null {
  const env = deps.env ?? process.env;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = signToken(payloadB64, resolveSigningSecret(env, record));
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  const parsed = sessionPayloadSchema.safeParse(decoded);
  if (!parsed.success) return null;

  const nowSec = Math.floor((deps.nowMs ?? Date.now)() / 1_000);
  if (parsed.data.exp <= nowSec) return null;
  if (parsed.data.keyId !== deriveKeyId(record)) return null;

  return parsed.data;
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function loginRateLimitKey(ip: string): string {
  const ipHash = createHash("sha256").update(ip).digest("hex").slice(0, 16);
  return `rl:${ipHash}:porras-admin-login`;
}

export function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function isSecureCookieEnv(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV === "production" || env.VERCEL === "1";
}

export function buildAdminSessionCookie(
  token: string,
  env: Record<string, string | undefined> = process.env,
): {
  name: string;
  value: string;
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  maxAge: number;
} {
  return {
    name: ADMIN_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: isSecureCookieEnv(env),
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  };
}

export function buildClearAdminCookie(env: Record<string, string | undefined> = process.env): {
  name: string;
  value: "";
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  maxAge: 0;
} {
  return {
    name: ADMIN_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: isSecureCookieEnv(env),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  };
}

export type LoginResult =
  | { ok: true; token: string; session: AdminSession }
  | { ok: false; status: 401 | 429 | 503; error: string; retryAfterSeconds?: number };

export async function authenticateAdminLogin(
  code: string,
  clientIp: string,
  deps: AdminAuthDeps = {},
): Promise<LoginResult> {
  const kv = deps.kv ?? getPorrasKv(deps.env);
  const env = deps.env ?? process.env;
  const rlKey = loginRateLimitKey(clientIp);

  // Comprobar si la IP ya agotó los intentos antes de ejecutar scrypt
  const existingAttemptsRaw = await kv.get(rlKey);
  const existingAttempts = existingAttemptsRaw ? Number(existingAttemptsRaw) : 0;
  if (Number.isFinite(existingAttempts) && existingAttempts >= ADMIN_LOGIN_MAX_ATTEMPTS) {
    return {
      ok: false,
      status: 429,
      error: "Demasiados intentos fallidos. Espera unos minutos antes de reintentar.",
      retryAfterSeconds: ADMIN_LOGIN_WINDOW_SECONDS,
    };
  }

  const record = await loadOrBootstrapAdminCode({ kv, env, nowMs: deps.nowMs });
  if (!record) {
    return {
      ok: false,
      status: 503,
      error: "Código de administrador no inicializado en el entorno.",
    };
  }

  if (!verifyAdminCodeHash(code, record)) {
    const rl = await kv.incrWithTtl(rlKey, ADMIN_LOGIN_WINDOW_SECONDS);
    const remaining = Math.max(0, ADMIN_LOGIN_MAX_ATTEMPTS - rl.count);
    const windowMinutes = Math.round(ADMIN_LOGIN_WINDOW_SECONDS / 60);
    if (remaining <= 0) {
      return {
        ok: false,
        status: 429,
        error: `Demasiados intentos fallidos. Espera ${Math.max(1, Math.ceil(rl.ttlSeconds / 60))} minutos antes de reintentar.`,
        retryAfterSeconds: rl.ttlSeconds,
      };
    }
    return {
      ok: false,
      status: 401,
      error: `Código incorrecto. Te ${remaining === 1 ? "queda 1 intento" : `quedan ${remaining} intentos`} antes de una pausa de ${windowMinutes} minutos.`,
    };
  }

  // Login válido: limpiar contador de fallos y emitir sesión firmada
  await kv.del(rlKey);
  const { token, session } = createSessionToken(record, { env, nowMs: deps.nowMs });
  return { ok: true, token, session };
}

export async function verifyAdminRequest(
  request: Request,
  deps: AdminAuthDeps = {},
): Promise<AdminSession | null> {
  const token = parseCookieHeader(request.headers.get("cookie"), ADMIN_COOKIE_NAME);
  if (!token) return null;

  try {
    const record = await loadOrBootstrapAdminCode(deps);
    if (!record) return null;
    return verifySessionToken(token, record, deps);
  } catch {
    return null;
  }
}

export type RequireAdminResult =
  { ok: true; session: AdminSession } | { ok: false; response: NextResponse };

/**
 * Guardia reutilizable para proteger cualquier Route Handler bajo `/api/porras/admin/*`.
 * Devuelve `401 Unauthorized` si la cookie falta, está manipulada, caducada o el código rotó.
 */
export async function requireAdmin(
  request: Request,
  deps: AdminAuthDeps = {},
): Promise<RequireAdminResult> {
  const session = await verifyAdminRequest(request, deps);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "No autorizado" },
        {
          status: 401,
          headers: { "Cache-Control": "no-store" },
        },
      ),
    };
  }
  return { ok: true, session };
}
