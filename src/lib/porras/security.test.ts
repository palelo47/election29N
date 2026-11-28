import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getPublicPorra, submitPublicParticipacion } from "@/lib/porras/public-service";
import { MemoryPorrasKv } from "@/lib/porras/redis";
import {
  MAX_PUBLIC_BODY_BYTES,
  OPCIONES_CATALUNYA_DEFECTO,
  OPCIONES_ESPANA_DEFECTO,
  PORRA_CIERRE_DEFECTO_ISO,
  PORRAS_REDIS_KEYS,
  PUBLIC_POST_RATE_LIMIT,
  type PorraAlmacenada,
} from "@/lib/porras/schemas";

function makePorra(overrides: Partial<PorraAlmacenada> = {}): PorraAlmacenada {
  const id = overrides.id ?? randomUUID();
  const tipo = overrides.tipo ?? "espana";
  return {
    id,
    nombre: "Porra de prueba",
    tipo,
    abierta: true,
    cierre: PORRA_CIERRE_DEFECTO_ISO,
    creadaEn: "2026-11-28T10:00:00.000Z",
    actualizadaEn: "2026-11-28T10:00:00.000Z",
    totalEscanos: tipo === "catalunya" ? 48 : 350,
    opciones: [...(tipo === "catalunya" ? OPCIONES_CATALUNYA_DEFECTO : OPCIONES_ESPANA_DEFECTO)],
    preguntasExtra: [],
    maxParticipantes: 200,
    ...overrides,
  };
}

function validEspanaPayload(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    nombre: "Ana García",
    nota: "Creo que sube la participación",
    escanos: {
      PP: 140,
      PSOE: 120,
      VOX: 35,
      FA: 30,
      REGIONALISTAS: 25,
    },
    ...overrides,
  });
}

function collectFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (full.endsWith(".ts") || full.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

describe("seguridad y aislamiento del módulo de porras (PR-04)", () => {
  it("GET público devuelve solo metadatos mínimos y nunca expone participantes ni contadores", async () => {
    const kv = new MemoryPorrasKv();
    const porra = makePorra();
    await kv.set(
      PORRAS_REDIS_KEYS.item(porra.id),
      JSON.stringify({ ...porra, campoInternoSecreto: "no-debe-salir" }),
    );
    await kv.hset(PORRAS_REDIS_KEYS.participaciones(porra.id), {
      "p-1": JSON.stringify({ nombre: "Participante Secreto", nota: "privado" }),
    });

    const beforeClose = Date.parse("2026-11-29T18:30:00.000Z");
    const res = await getPublicPorra(porra.id, "203.0.113.5", { kv, nowMs: () => beforeClose });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(Object.keys(res.data).sort()).toEqual([
        "aceptaVotos",
        "cierre",
        "id",
        "nombre",
        "opciones",
        "preguntasExtra",
        "tipo",
        "totalEscanos",
      ]);
      const serialized = JSON.stringify(res.data);
      expect(serialized).not.toContain("Participante Secreto");
      expect(serialized).not.toContain("campoInternoSecreto");
      expect(serialized).not.toContain("participantes");
      expect(res.data.aceptaVotos).toBe(true);
    }
  });

  it("rechaza UUIDs inválidos, inyecciones de clave Redis e IDs inexistentes con 404 genérico", async () => {
    const kv = new MemoryPorrasKv();
    const badIds = [
      "no-es-uuid",
      "../admin:code",
      "porras:admin:code",
      "*",
      randomUUID(), // UUID v4 válido pero inexistente
    ];

    for (const badId of badIds) {
      const g = await getPublicPorra(badId, "203.0.113.10", { kv });
      expect(g.ok).toBe(false);
      if (!g.ok) expect(g.status).toBe(404);

      const p = await submitPublicParticipacion(badId, validEspanaPayload(), "203.0.113.11", {
        kv,
      });
      expect(p.ok).toBe(false);
      if (!p.ok) expect(p.status).toBe(404);
    }
  });

  it("hace cumplir el cierre a las 20:00 Europe/Madrid (19:00 UTC) estrictamente en servidor", async () => {
    const kv = new MemoryPorrasKv();
    const porra = makePorra();
    await kv.set(PORRAS_REDIS_KEYS.item(porra.id), JSON.stringify(porra));

    // 19:59:59 Europe/Madrid (18:59:59Z) -> aceptado
    const oneSecBefore = Date.parse("2026-11-29T18:59:59.000Z");
    const okRes = await submitPublicParticipacion(porra.id, validEspanaPayload(), "198.51.100.1", {
      kv,
      nowMs: () => oneSecBefore,
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.status).toBe(201);

    // 20:00:00 Europe/Madrid (19:00:00Z) -> rechazado con 403
    const exactCutoff = Date.parse("2026-11-29T19:00:00.000Z");
    const closedRes = await submitPublicParticipacion(
      porra.id,
      validEspanaPayload({ nombre: "Tardío" }),
      "198.51.100.2",
      { kv, nowMs: () => exactCutoff },
    );
    expect(closedRes.ok).toBe(false);
    if (!closedRes.ok) expect(closedRes.status).toBe(403);

    // GET tras las 20:00 informa aceptaVotos=false
    const getClosed = await getPublicPorra(porra.id, "198.51.100.2", {
      kv,
      nowMs: () => exactCutoff,
    });
    expect(getClosed.ok).toBe(true);
    if (getClosed.ok) expect(getClosed.data.aceptaVotos).toBe(false);
  });

  it("valida estrictamente Zod: suma de escaños, claves desconocidas, HTML, campos extra y tamaño de payload", async () => {
    const kv = new MemoryPorrasKv();
    const porra = makePorra({
      tipo: "catalunya",
      preguntasExtra: [{ id: "entra-x", tipo: "binaria", enunciado: "¿Entra X en el Congreso?" }],
    });
    await kv.set(PORRAS_REDIS_KEYS.item(porra.id), JSON.stringify(porra));
    const before = Date.parse("2026-11-29T18:00:00.000Z");

    // Payload > 4 KB -> 413
    const huge = JSON.stringify({ nombre: "A", nota: "x".repeat(MAX_PUBLIC_BODY_BYTES + 100) });
    const res413 = await submitPublicParticipacion(porra.id, huge, "198.51.100.20", {
      kv,
      nowMs: () => before,
    });
    expect(res413.status).toBe(413);

    // HTML en nombre -> 400
    const xss = JSON.stringify({
      nombre: "<script>alert(1)</script>",
      nota: "",
      escanos: { PSC: 19, JUNTS: 7, ERC: 7, PP: 6, VOX: 2, COMUNS: 5, AC: 1, CUP: 1 },
    });
    const resXss = await submitPublicParticipacion(porra.id, xss, "198.51.100.21", {
      kv,
      nowMs: () => before,
    });
    expect(resXss.status).toBe(400);

    // Campo extra inyectado (.strict()) -> 400
    const injected = JSON.stringify({
      nombre: "Marc",
      nota: "ok",
      escanos: { PSC: 19, JUNTS: 7, ERC: 7, PP: 6, VOX: 2, COMUNS: 5, AC: 1, CUP: 1 },
      isAdmin: true,
    });
    const resInjected = await submitPublicParticipacion(porra.id, injected, "198.51.100.22", {
      kv,
      nowMs: () => before,
    });
    expect(resInjected.status).toBe(400);

    // Suma incorrecta (47 en vez de 48) -> 400
    const badSum = JSON.stringify({
      nombre: "Marc",
      nota: "ok",
      escanos: { PSC: 18, JUNTS: 7, ERC: 7, PP: 6, VOX: 2, COMUNS: 5, AC: 1, CUP: 1 },
    });
    const resSum = await submitPublicParticipacion(porra.id, badSum, "198.51.100.23", {
      kv,
      nowMs: () => before,
    });
    expect(resSum.status).toBe(400);

    // Válida en Catalunya con pregunta binaria -> 201
    const okCat = JSON.stringify({
      nombre: "Laia",
      nota: "Porra Catalunya",
      escanos: { PSC: 19, JUNTS: 7, ERC: 7, PP: 6, VOX: 2, COMUNS: 5, AC: 1, CUP: 1 },
      respuestasExtra: { "entra-x": true },
    });
    const resOk = await submitPublicParticipacion(porra.id, okCat, "198.51.100.24", {
      kv,
      nowMs: () => before,
    });
    expect(resOk.status).toBe(201);
  });

  it("aplica rate limiting por IP (429) y límite máximo de participaciones (409)", async () => {
    const kv = new MemoryPorrasKv();
    const porra = makePorra({ maxParticipantes: 2 });
    await kv.set(PORRAS_REDIS_KEYS.item(porra.id), JSON.stringify(porra));
    const before = Date.parse("2026-11-29T18:00:00.000Z");

    // 2 participaciones válidas llenan el cupo
    expect(
      (
        await submitPublicParticipacion(porra.id, validEspanaPayload(), "198.51.100.50", {
          kv,
          nowMs: () => before,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await submitPublicParticipacion(porra.id, validEspanaPayload(), "198.51.100.51", {
          kv,
          nowMs: () => before,
        })
      ).status,
    ).toBe(201);

    // Tercera participación -> 409 cupo lleno
    const full = await submitPublicParticipacion(porra.id, validEspanaPayload(), "198.51.100.52", {
      kv,
      nowMs: () => before,
    });
    expect(full.status).toBe(409);

    // Rate limit por IP al superar PUBLIC_POST_RATE_LIMIT.max
    const spamIp = "198.51.100.99";
    for (let i = 0; i < PUBLIC_POST_RATE_LIMIT.max; i++) {
      await submitPublicParticipacion(porra.id, "{invalid", spamIp, { kv, nowMs: () => before });
    }
    const limited = await submitPublicParticipacion(porra.id, validEspanaPayload(), spamIp, {
      kv,
      nowMs: () => before,
    });
    expect(limited.ok).toBe(false);
    if (!limited.ok) {
      expect(limited.status).toBe(429);
      expect(limited.retryAfterSeconds).toBeGreaterThan(0);
    }
  });

  it("ningún componente cliente importa módulos de BD/auth ni referencia secretos de Upstash", () => {
    const srcDir = path.join(process.cwd(), "src");
    const files = collectFiles(srcDir);
    const forbidden = [
      "process.env.KV_REST_API_URL",
      "process.env.KV_REST_API_TOKEN",
      "process.env.UPSTASH_REDIS_REST_TOKEN",
      "process.env.PORRAS_ADMIN_CODE",
      "process.env.PORRAS_SESSION_SECRET",
      "@/lib/porras/redis",
      "@/lib/porras/admin-auth",
      "@/lib/porras/public-service",
    ];

    for (const file of files) {
      const content = readFileSync(file, "utf8");
      const isClientComponent = /^\s*["']use client["'];?/m.test(content);
      if (!isClientComponent) continue;
      for (const token of forbidden) {
        expect(content, `${file} no debe referenciar ${token}`).not.toContain(token);
      }
    }
  });
});
