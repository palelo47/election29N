import { createHash, randomUUID } from "node:crypto";
import { getPorrasKv, type PorrasKv } from "./redis";
import {
  MAX_PUBLIC_BODY_BYTES,
  PUBLIC_GET_RATE_LIMIT,
  PUBLIC_POST_RATE_LIMIT,
  participacionInputSchema,
  porraSchema,
  uuidV4Schema,
} from "./schemas";
import {
  aPorraPublica,
  CLAVES_PORRAS,
  LIMITES_PORRA,
  porraAbierta,
  TIPOS_PORRA,
  type ErrorParticipacion,
  type Participacion,
  type Porra,
  type PorraPublica,
  type RespuestaExtra,
} from "./types";

export interface PublicPorrasDeps {
  kv?: PorrasKv;
  env?: Record<string, string | undefined>;
  nowMs?: () => number;
}

export function isPorraOpenForVoting(porra: Porra, nowMs: number): boolean {
  return porraAbierta(porra, new Date(nowMs));
}

/**
 * Proyección por lista blanca: solo los campos mínimos para renderizar el formulario.
 * Nunca expone contadores, participantes ni campos internos/de admin.
 */
export function sanitizePorraForPublic(porra: Porra, nowMs: number): PorraPublica {
  return aPorraPublica(porra, new Date(nowMs));
}

function publicRateLimitKey(ip: string, action: "get" | "post"): string {
  const ipHash = createHash("sha256").update(ip).digest("hex").slice(0, 16);
  return CLAVES_PORRAS.rateLimit(ipHash, `porras-public-${action}`);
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

async function loadPorraById(kv: PorrasKv, id: string): Promise<Porra | null> {
  if (!uuidV4Schema.safeParse(id).success) return null;
  const raw = await kv.get(CLAVES_PORRAS.porra(id));
  if (!raw) return null;
  try {
    const parsed = porraSchema.safeParse(JSON.parse(raw));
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
      status: 400 | 404 | 409 | 413 | 429;
      code: ErrorParticipacion;
      error: string;
      campos?: Record<string, string>;
      retryAfterSeconds?: number;
    };

export async function submitPublicParticipacion(
  id: string,
  rawBodyText: string,
  clientIp: string,
  deps: PublicPorrasDeps = {},
): Promise<SubmitParticipacionResult> {
  if (Buffer.byteLength(rawBodyText, "utf8") > MAX_PUBLIC_BODY_BYTES) {
    return {
      ok: false,
      status: 413,
      code: "invalida",
      error: "La solicitud excede el tamaño máximo permitido.",
    };
  }

  const kv = deps.kv ?? getPorrasKv(deps.env);
  const nowMs = (deps.nowMs ?? Date.now)();

  const rl = await checkPublicRateLimit(kv, clientIp, "post");
  if (!rl.allowed) {
    return {
      ok: false,
      status: 429,
      code: "demasiadas_peticiones",
      error: "Has enviado demasiadas participaciones recientemente. Espera unos minutos.",
      retryAfterSeconds: rl.retryAfterSeconds,
    };
  }

  if (!uuidV4Schema.safeParse(id).success) {
    return {
      ok: false,
      status: 404,
      code: "no_encontrada",
      error: "Porra no encontrada.",
    };
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBodyText);
  } catch {
    return {
      ok: false,
      status: 400,
      code: "invalida",
      error: "El cuerpo JSON no es válido.",
    };
  }

  const parsedInput = participacionInputSchema.safeParse(rawJson);
  if (!parsedInput.success) {
    const campos: Record<string, string> = {};
    for (const issue of parsedInput.error.issues) {
      const key = issue.path.join(".") || "general";
      if (!campos[key]) campos[key] = issue.message;
    }
    const firstIssue = parsedInput.error.issues[0]?.message ?? "Datos de participación no válidos.";
    return { ok: false, status: 400, code: "invalida", error: firstIssue, campos };
  }

  const porra = await loadPorraById(kv, id);
  if (!porra) {
    return { ok: false, status: 404, code: "no_encontrada", error: "Porra no encontrada." };
  }

  if (!isPorraOpenForVoting(porra, nowMs)) {
    return {
      ok: false,
      status: 409,
      code: "cerrada",
      error: "Esta porra ya está cerrada y no acepta más participaciones.",
    };
  }

  const def = TIPOS_PORRA[porra.tipo];
  const allowedIds = new Set(def.opciones.map((o) => o.id));
  for (const key of Object.keys(parsedInput.data.escanos)) {
    if (!allowedIds.has(key)) {
      return {
        ok: false,
        status: 400,
        code: "invalida",
        error: `Opción no válida para esta porra: ${key}.`,
        campos: { escanos: `Opción no válida: ${key}.` },
      };
    }
  }

  const normalizedEscanos: Record<string, number> = {};
  let sumaEscanos = 0;
  for (const op of def.opciones) {
    const val = parsedInput.data.escanos[op.id];
    if (val === undefined) {
      return {
        ok: false,
        status: 400,
        code: "invalida",
        error: `Falta indicar los escaños de ${op.siglas}.`,
        campos: { escanos: `Falta indicar los escaños de ${op.siglas}.` },
      };
    }
    normalizedEscanos[op.id] = val;
    sumaEscanos += val;
  }

  if (sumaEscanos !== def.escanosTotales) {
    const msg = `La suma de escaños debe ser exactamente ${def.escanosTotales} (actual: ${sumaEscanos}).`;
    return {
      ok: false,
      status: 400,
      code: "invalida",
      error: msg,
      campos: { escanos: msg },
    };
  }

  // Validar preguntas extra configuradas en la porra
  const preguntasMap = new Map(porra.preguntas.map((q) => [q.id, q]));
  const normalizedRespuestas: Record<string, RespuestaExtra> = {};
  for (const [qId, answer] of Object.entries(parsedInput.data.respuestas)) {
    const qDef = preguntasMap.get(qId);
    if (!qDef) {
      return {
        ok: false,
        status: 400,
        code: "invalida",
        error: `Pregunta adicional desconocida: ${qId}.`,
        campos: { [`respuestas.${qId}`]: "Pregunta desconocida." },
      };
    }
    if (qDef.tipo === "binaria" && typeof answer !== "boolean") {
      return {
        ok: false,
        status: 400,
        code: "invalida",
        error: `La pregunta ${qId} requiere una respuesta sí/no.`,
        campos: { [`respuestas.${qId}`]: "Requiere sí o no." },
      };
    }
    if (qDef.tipo === "corta" && typeof answer !== "string") {
      return {
        ok: false,
        status: 400,
        code: "invalida",
        error: `La pregunta ${qId} requiere texto.`,
        campos: { [`respuestas.${qId}`]: "Requiere texto." },
      };
    }
    normalizedRespuestas[qId] = answer;
  }

  for (const q of porra.preguntas) {
    if (q.obligatoria && normalizedRespuestas[q.id] === undefined) {
      return {
        ok: false,
        status: 400,
        code: "invalida",
        error: `Falta responder a «${q.enunciado}».`,
        campos: { [`respuestas.${q.id}`]: "Respuesta obligatoria." },
      };
    }
  }

  const participacionesKey = CLAVES_PORRAS.participaciones(id);
  const currentCount = await kv.hlen(participacionesKey);
  if (currentCount >= LIMITES_PORRA.participacionesMaxPorPorra) {
    return {
      ok: false,
      status: 409,
      code: "llena",
      error: "Esta porra ha alcanzado el número máximo de participaciones.",
    };
  }

  const participacion: Participacion = {
    id: randomUUID(),
    porraId: id,
    nombre: parsedInput.data.nombre,
    nota: parsedInput.data.nota,
    escanos: normalizedEscanos,
    respuestas: normalizedRespuestas,
    creadaEn: new Date(nowMs).toISOString(),
  };

  await kv.hset(participacionesKey, {
    [participacion.id]: JSON.stringify(participacion),
  });

  return { ok: true, status: 201 };
}
