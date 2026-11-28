import { randomUUID } from "node:crypto";
import { getPorrasKv, type PorrasKv } from "./redis";
import {
  crearPorraAdminSchema,
  editarPorraAdminSchema,
  participacionSchema,
  porraSchema,
  uuidV4Schema,
} from "./schemas";
import {
  CIERRE_POR_DEFECTO,
  CLAVES_PORRAS,
  porraAbierta,
  type Participacion,
  type Porra,
  type PorraResumenAdmin,
} from "./types";

export interface AdminPorrasDeps {
  kv?: PorrasKv;
  env?: Record<string, string | undefined>;
  nowMs?: () => number;
}

export interface PorraDetalleAdmin {
  porra: Porra;
  abierta: boolean;
  participantes: number;
  participaciones: Participacion[];
}

function toResumen(
  porra: Porra,
  participantes: number,
  nowMs: number,
  finalizada = false,
): PorraResumenAdmin {
  return {
    id: porra.id,
    nombre: porra.nombre,
    tipo: porra.tipo,
    cierre: porra.cierre,
    abierta: porraAbierta(porra, new Date(nowMs)),
    finalizada,
    participantes,
    creadaEn: porra.creadaEn,
  };
}

async function readPorra(kv: PorrasKv, id: string): Promise<Porra | null> {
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

export async function listPorrasAdmin(deps: AdminPorrasDeps = {}): Promise<PorraResumenAdmin[]> {
  const kv = deps.kv ?? getPorrasKv(deps.env);
  const nowMs = (deps.nowMs ?? Date.now)();

  const ids = await kv.zrevrange(CLAVES_PORRAS.indice, 0, -1);
  if (ids.length === 0) return [];

  const items = await Promise.all(
    ids.map(async (id) => {
      const [porra, count, final] = await Promise.all([
        readPorra(kv, id),
        kv.hlen(CLAVES_PORRAS.participaciones(id)),
        kv.get(CLAVES_PORRAS.final(id)),
      ]);
      if (!porra) return null;
      return toResumen(porra, count, nowMs, final !== null);
    }),
  );

  return items.filter((item): item is PorraResumenAdmin => item !== null);
}

export async function getPorraDetalleAdmin(
  id: string,
  deps: AdminPorrasDeps = {},
): Promise<PorraDetalleAdmin | null> {
  const kv = deps.kv ?? getPorrasKv(deps.env);
  const nowMs = (deps.nowMs ?? Date.now)();

  const porra = await readPorra(kv, id);
  if (!porra) return null;

  const rawMap = await kv.hgetall(CLAVES_PORRAS.participaciones(id));
  const participaciones: Participacion[] = [];
  for (const raw of Object.values(rawMap)) {
    try {
      const parsed = participacionSchema.safeParse(JSON.parse(raw));
      if (parsed.success) participaciones.push(parsed.data);
    } catch {
      // Ignorar entradas corruptas sin romper la vista de admin
    }
  }

  participaciones.sort((a, b) => Date.parse(b.creadaEn) - Date.parse(a.creadaEn));

  return {
    porra,
    abierta: porraAbierta(porra, new Date(nowMs)),
    participantes: participaciones.length,
    participaciones,
  };
}

export type CreatePorraResult =
  | { ok: true; status: 201; porra: Porra; resumen: PorraResumenAdmin }
  | { ok: false; status: 400; error: string; campos?: Record<string, string> };

export async function createPorraAdmin(
  rawBody: unknown,
  deps: AdminPorrasDeps = {},
): Promise<CreatePorraResult> {
  const parsed = crearPorraAdminSchema.safeParse(rawBody);
  if (!parsed.success) {
    const campos: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const k = issue.path.join(".") || "general";
      if (!campos[k]) campos[k] = issue.message;
    }
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Datos de porra no válidos.",
      campos,
    };
  }

  const kv = deps.kv ?? getPorrasKv(deps.env);
  const nowMs = (deps.nowMs ?? Date.now)();
  const nowIso = new Date(nowMs).toISOString();

  const porra: Porra = {
    id: randomUUID(),
    nombre: parsed.data.nombre,
    tipo: parsed.data.tipo,
    cierre: parsed.data.cierre ?? CIERRE_POR_DEFECTO,
    cerradaManualmente: parsed.data.cerradaManualmente ?? false,
    preguntas: parsed.data.preguntas ?? [],
    creadaEn: nowIso,
    actualizadaEn: nowIso,
  };

  await Promise.all([
    kv.set(CLAVES_PORRAS.porra(porra.id), JSON.stringify(porra)),
    kv.zadd(CLAVES_PORRAS.indice, nowMs, porra.id),
  ]);

  return {
    ok: true,
    status: 201,
    porra,
    resumen: toResumen(porra, 0, nowMs),
  };
}

export type UpdatePorraResult =
  | { ok: true; status: 200; porra: Porra; resumen: PorraResumenAdmin }
  | { ok: false; status: 400 | 404 | 409; error: string; campos?: Record<string, string> };

export async function updatePorraAdmin(
  id: string,
  rawBody: unknown,
  deps: AdminPorrasDeps = {},
): Promise<UpdatePorraResult> {
  const parsed = editarPorraAdminSchema.safeParse(rawBody);
  if (!parsed.success) {
    const campos: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const k = issue.path.join(".") || "general";
      if (!campos[k]) campos[k] = issue.message;
    }
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Datos de actualización no válidos.",
      campos,
    };
  }

  const kv = deps.kv ?? getPorrasKv(deps.env);
  const nowMs = (deps.nowMs ?? Date.now)();

  const existing = await readPorra(kv, id);
  if (!existing) {
    return { ok: false, status: 404, error: "Porra no encontrada." };
  }

  const [participantes, final] = await Promise.all([
    kv.hlen(CLAVES_PORRAS.participaciones(id)),
    kv.get(CLAVES_PORRAS.final(id)),
  ]);
  const finalizada = final !== null;
  if (finalizada && parsed.data.cerradaManualmente === false) {
    return {
      ok: false,
      status: 409,
      error: "Una porra finalizada no se puede volver a abrir.",
    };
  }
  if (parsed.data.tipo !== undefined && parsed.data.tipo !== existing.tipo && participantes > 0) {
    return {
      ok: false,
      status: 409,
      error: "No se puede cambiar el tipo cuando ya hay participaciones.",
    };
  }

  const updated: Porra = {
    ...existing,
    nombre: parsed.data.nombre ?? existing.nombre,
    tipo: parsed.data.tipo ?? existing.tipo,
    cierre: parsed.data.cierre ?? existing.cierre,
    cerradaManualmente: parsed.data.cerradaManualmente ?? existing.cerradaManualmente,
    preguntas: parsed.data.preguntas ?? existing.preguntas,
    actualizadaEn: new Date(nowMs).toISOString(),
  };

  await kv.set(CLAVES_PORRAS.porra(id), JSON.stringify(updated));

  return {
    ok: true,
    status: 200,
    porra: updated,
    resumen: toResumen(updated, participantes, nowMs, finalizada),
  };
}

export type DeletePorraResult =
  { ok: true; status: 200 } | { ok: false; status: 404; error: string };

export async function deletePorraAdmin(
  id: string,
  deps: AdminPorrasDeps = {},
): Promise<DeletePorraResult> {
  const kv = deps.kv ?? getPorrasKv(deps.env);
  const existing = await readPorra(kv, id);
  if (!existing) {
    return { ok: false, status: 404, error: "Porra no encontrada." };
  }

  await Promise.all([
    kv.del(CLAVES_PORRAS.porra(id), CLAVES_PORRAS.participaciones(id), CLAVES_PORRAS.final(id)),
    kv.zrem(CLAVES_PORRAS.indice, id),
  ]);

  return { ok: true, status: 200 };
}
