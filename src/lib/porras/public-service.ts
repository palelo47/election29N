import { createHash, randomUUID } from "node:crypto";
import { getPorrasKv, type PorrasKv } from "./redis";
import {
  MAX_PUBLIC_BODY_BYTES,
  PORRAS_REDIS_KEYS,
  PUBLIC_GET_RATE_LIMIT,
  PUBLIC_POST_RATE_LIMIT,
  participacionInputSchema,
  porraAlmacenadaSchema,
  uuidV4Schema,
  type ParticipacionAlmacenada,
  type PorraAlmacenada,
  type PorraPublica,
} from "./schemas";

export interface PublicPorrasDeps {
  kv?: PorrasKv;
  env?: Record<string, string | undefined>;
  nowMs?: () => number;
}

export function isPorraOpenForVoting(porra: PorraAlmacenada, nowMs: number): boolean {
  if (!porra.abierta) return false;
  const cierreMs = Date.parse(porra.cierre);
  if (!Number.isFinite(cierreMs)) return false;
  return nowMs < cierreMs;
}

/**
 * Proyección por lista blanca: solo los campos mínimos para renderizar el formulario.
 * Nunca expone contadores, participantes ni campos internos/de admin.
 */
export function sanitizePorraForPublic(porra: PorraAlmacenada, nowMs: number): PorraPublica {
  return {
    id: porra.id,
    nombre: porra.nombre,
    tipo: porra.tipo,
    aceptaVotos: isPorraOpenForVoting(porra, nowMs),
    cierre: porra.cierre,
    totalEscanos: porra.totalEscanos,
    opciones: porra.opciones.map((op) => ({
      id: op.id,
      siglas: op.siglas,
      nombre: op.nombre,
      color: op.color,
    })),
    preguntasExtra: porra.preguntasExtra.map((q) => ({ ...q })),
  };
}

function publicRateLimitKey(ip: string, action: "get" | "post"): string {
  const ipHash = createHash("sha256").update(ip).digest("hex").slice(0, 16);
  return `rl:${ipHash}:porras-public-${action}`;
}

export async function checkPublicRateLimit(
  kv: PorrasKv,
  ip: string,
  action: "get" | "post",
): Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number }> {
  const policy = action === "post" ? PUBLIC_POST_RATE_LIMIT : PUBLIC_GET_RATE_LIMIT;
  const key = publicRateLimitKey(ip, action);
  const res = await kv.incrWithTtl(key, policy.windowSeconds);
  if (res.count > policy.max) {
    return { allowed: false, retryAfterSeconds: res.ttlSeconds };
  }
  return { allowed: true };
}

async function loadPorraById(kv: PorrasKv, id: string): Promise<PorraAlmacenada | null> {
  if (!uuidV4Schema.safeParse(id).success) return null;
  const raw = await kv.get(PORRAS_REDIS_KEYS.item(id));
  if (!raw) return null;
  try {
    const parsed = porraAlmacenadaSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export type GetPublicPorraResult =
  | { ok: true; status: 200; data: PorraPublica }
  | { ok: false; status: 404 | 429; error: string; retryAfterSeconds?: number };

export async function getPublicPorra(
  id: string,
  clientIp: string,
  deps: PublicPorrasDeps = {},
): Promise<GetPublicPorraResult> {
  const kv = deps.kv ?? getPorrasKv(deps.env);
  const nowMs = (deps.nowMs ?? Date.now)();

  const rl = await checkPublicRateLimit(kv, clientIp, "get");
  if (!rl.allowed) {
    return {
      ok: false,
      status: 429,
      error: "Demasiadas solicitudes. Inténtalo de nuevo en unos segundos.",
      retryAfterSeconds: rl.retryAfterSeconds,
    };
  }

  const porra = await loadPorraById(kv, id);
  if (!porra) {
    return { ok: false, status: 404, error: "Porra no encontrada." };
  }

  return {
    ok: true,
    status: 200,
    data: sanitizePorraForPublic(porra, nowMs),
  };
}

export type SubmitParticipacionResult =
  | { ok: true; status: 201 }
  | {
      ok: false;
      status: 400 | 403 | 404 | 409 | 413 | 429;
      error: string;
      retryAfterSeconds?: number;
    };

export async function submitPublicParticipacion(
  id: string,
  rawBodyText: string,
  clientIp: string,
  deps: PublicPorrasDeps = {},
): Promise<SubmitParticipacionResult> {
  if (Buffer.byteLength(rawBodyText, "utf8") > MAX_PUBLIC_BODY_BYTES) {
    return { ok: false, status: 413, error: "La solicitud excede el tamaño máximo permitido." };
  }

  const kv = deps.kv ?? getPorrasKv(deps.env);
  const nowMs = (deps.nowMs ?? Date.now)();

  const rl = await checkPublicRateLimit(kv, clientIp, "post");
  if (!rl.allowed) {
    return {
      ok: false,
      status: 429,
      error: "Has enviado demasiadas participaciones recientemente. Espera unos minutos.",
      retryAfterSeconds: rl.retryAfterSeconds,
    };
  }

  if (!uuidV4Schema.safeParse(id).success) {
    return { ok: false, status: 404, error: "Porra no encontrada." };
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBodyText);
  } catch {
    return { ok: false, status: 400, error: "El cuerpo JSON no es válido." };
  }

  const parsedInput = participacionInputSchema.safeParse(rawJson);
  if (!parsedInput.success) {
    const firstIssue = parsedInput.error.issues[0]?.message ?? "Datos de participación no válidos.";
    return { ok: false, status: 400, error: firstIssue };
  }

  const porra = await loadPorraById(kv, id);
  if (!porra) {
    return { ok: false, status: 404, error: "Porra no encontrada." };
  }

  if (!isPorraOpenForVoting(porra, nowMs)) {
    return {
      ok: false,
      status: 403,
      error: "Esta porra ya está cerrada y no acepta más participaciones.",
    };
  }

  // Validar exactamente las claves permitidas de escaños y su suma total
  const allowedIds = new Set(porra.opciones.map((o) => o.id));
  const submittedEntries = Object.entries(parsedInput.data.escanos);
  for (const [key] of submittedEntries) {
    if (!allowedIds.has(key)) {
      return { ok: false, status: 400, error: `Opción no válida para esta porra: ${key}.` };
    }
  }

  const normalizedEscanos: Record<string, number> = {};
  let sumaEscanos = 0;
  for (const op of porra.opciones) {
    const val = parsedInput.data.escanos[op.id];
    if (val === undefined) {
      return { ok: false, status: 400, error: `Falta indicar los escaños de ${op.siglas}.` };
    }
    normalizedEscanos[op.id] = val;
    sumaEscanos += val;
  }

  if (sumaEscanos !== porra.totalEscanos) {
    return {
      ok: false,
      status: 400,
      error: `La suma de escaños debe ser exactamente ${porra.totalEscanos} (actual: ${sumaEscanos}).`,
    };
  }

  // Validar preguntas extra (si la porra tiene preguntas binarias/numéricas configuradas)
  const preguntasMap = new Map(porra.preguntasExtra.map((q) => [q.id, q]));
  const normalizedExtra: Record<string, boolean | number> = {};
  for (const [qId, answer] of Object.entries(parsedInput.data.respuestasExtra)) {
    const def = preguntasMap.get(qId);
    if (!def) {
      return { ok: false, status: 400, error: `Pregunta adicional desconocida: ${qId}.` };
    }
    if (def.tipo === "binaria" && typeof answer !== "boolean") {
      return { ok: false, status: 400, error: `La pregunta ${qId} requiere una respuesta sí/no.` };
    }
    if (def.tipo === "numero") {
      if (typeof answer !== "number" || answer < def.min || answer > def.max) {
        return {
          ok: false,
          status: 400,
          error: `La respuesta a ${qId} debe estar entre ${def.min} y ${def.max}.`,
        };
      }
    }
    normalizedExtra[qId] = answer;
  }

  const participacionesKey = PORRAS_REDIS_KEYS.participaciones(id);
  const currentCount = await kv.hlen(participacionesKey);
  if (currentCount >= porra.maxParticipantes) {
    return {
      ok: false,
      status: 409,
      error: "Esta porra ha alcanzado el número máximo de participaciones.",
    };
  }

  const participacion: ParticipacionAlmacenada = {
    id: randomUUID(),
    porraId: id,
    nombre: parsedInput.data.nombre,
    nota: parsedInput.data.nota,
    escanos: normalizedEscanos,
    respuestasExtra: normalizedExtra,
    creadaEn: new Date(nowMs).toISOString(),
  };

  await kv.hset(participacionesKey, {
    [participacion.id]: JSON.stringify(participacion),
  });

  return { ok: true, status: 201 };
}
