import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getPublicPorra, submitPublicParticipacion } from "@/lib/porras/public-service";
import { MemoryPorrasKv } from "@/lib/porras/redis";
import { MAX_PUBLIC_BODY_BYTES, PUBLIC_POST_RATE_LIMIT } from "@/lib/porras/schemas";
import { CIERRE_POR_DEFECTO, CLAVES_PORRAS, LIMITES_PORRA, type Porra } from "@/lib/porras/types";

function makePorra(overrides: Partial<Porra> = {}): Porra {
  return {
    id: overrides.id ?? randomUUID(),
    nombre: "Porra de prueba",
    tipo: overrides.tipo ?? "espana",
    cierre: CIERRE_POR_DEFECTO,
    cerradaManualmente: false,
    preguntas: [],
    creadaEn: "2026-11-28T10:00:00.000Z",
    actualizadaEn: "2026-11-28T10:00:00.000Z",
    ...overrides,
  };
}

function validEspanaPayload(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    nombre: "Ana García",
    nota: "Creo que sube la participación",
    escanos: {
      pp: 140,
      psoe: 120,
      vox: 35,
      fa: 30,
      regionalistas: 25,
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
      CLAVES_PORRAS.porra(porra.id),
      JSON.stringify({ ...porra, campoInternoSecreto: "no-debe-salir" }),
    );
    await kv.hset(CLAVES_PORRAS.participaciones(porra.id), {
      "p-1": JSON.stringify({ nombre: "Participante Secreto", nota: "privado" }),
    });

    const beforeClose = Date.parse("2026-11-29T18:30:00.000Z");
    const res = await getPublicPorra(porra.id, "203.0.113.5", { kv, nowMs: () => beforeClose });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(Object.keys(res.data).sort()).toEqual([
        "aceptaParticipaciones",
        "ambito",
        "cierre",
        "escanosTotales",
        "id",
        "nombre",
        "opciones",
        "preguntas",
        "tipo",
      ]);
      const serialized = JSON.stringify(res.data);
      expect(serialized).not.toContain("Participante Secreto");
      expect(serialized).not.toContain("campoInternoSecreto");
      expect(serialized).not.toContain("participantes");
      expect(res.data.aceptaParticipaciones).toBe(true);
    }
  });

  it("rechaza UUIDs inválidos, inyecciones de clave Redis e IDs inexistentes con 404 genérico", async () => {
    const kv = new MemoryPorrasKv();
    const badIds = ["no-es-uuid", "../admin:code", "porras:admin:code", "*", randomUUID()];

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
    await kv.set(CLAVES_PORRAS.porra(porra.id), JSON.stringify(porra));

    const oneSecBefore = Date.parse("2026-11-29T18:59:59.000Z");
    const okRes = await submitPublicParticipacion(porra.id, validEspanaPayload(), "198.51.100.1", {
      kv,
      nowMs: () => oneSecBefore,
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.status).toBe(201);

    const exactCutoff = Date.parse("2026-11-29T19:00:00.000Z");
    const closedRes = await submitPublicParticipacion(
      porra.id,
      validEspanaPayload({ nombre: "Tardío" }),
      "198.51.100.2",
      { kv, nowMs: () => exactCutoff },
    );
    expect(closedRes.ok).toBe(false);
    if (!closedRes.ok) {
      expect(closedRes.status).toBe(409);
      expect(closedRes.code).toBe("cerrada");
    }

    const getClosed = await getPublicPorra(porra.id, "198.51.100.2", {
      kv,
      nowMs: () => exactCutoff,
    });
    expect(getClosed.ok).toBe(true);
    if (getClosed.ok) expect(getClosed.data.aceptaParticipaciones).toBe(false);
  });

  it("valida estrictamente Zod: suma de escaños, claves desconocidas, HTML, campos extra y tamaño", async () => {
    const kv = new MemoryPorrasKv();
    const porra = makePorra({
      tipo: "catalunya",
      preguntas: [
        {
          id: "entra-x",
          tipo: "binaria",
          enunciado: "¿Entra X en el Congreso?",
          obligatoria: false,
        },
      ],
    });
    await kv.set(CLAVES_PORRAS.porra(porra.id), JSON.stringify(porra));
    const before = Date.parse("2026-11-29T18:00:00.000Z");

    const huge = JSON.stringify({ nombre: "A", nota: "x".repeat(MAX_PUBLIC_BODY_BYTES + 100) });
    expect(
      (
        await submitPublicParticipacion(porra.id, huge, "198.51.100.20", {
          kv,
          nowMs: () => before,
        })
      ).status,
    ).toBe(413);

    const xss = JSON.stringify({
      nombre: "<script>alert(1)</script>",
      nota: "",
      escanos: { psc: 19, erc: 8, junts: 7, pp: 6, vox: 3, comuns: 4, otros: 1 },
    });
    expect(
      (await submitPublicParticipacion(porra.id, xss, "198.51.100.21", { kv, nowMs: () => before }))
        .status,
    ).toBe(400);

    const injected = JSON.stringify({
      nombre: "Marc",
      nota: "ok",
      escanos: { psc: 19, erc: 8, junts: 7, pp: 6, vox: 3, comuns: 4, otros: 1 },
      isAdmin: true,
    });
    expect(
      (
        await submitPublicParticipacion(porra.id, injected, "198.51.100.22", {
          kv,
          nowMs: () => before,
        })
      ).status,
    ).toBe(400);

    const badSum = JSON.stringify({
      nombre: "Marc",
      nota: "ok",
      escanos: { psc: 18, erc: 8, junts: 7, pp: 6, vox: 3, comuns: 4, otros: 1 },
    });
    expect(
      (
        await submitPublicParticipacion(porra.id, badSum, "198.51.100.23", {
          kv,
          nowMs: () => before,
        })
      ).status,
    ).toBe(400);

    const okCat = JSON.stringify({
      nombre: "Laia",
      nota: "Porra Catalunya",
      escanos: { psc: 19, erc: 8, junts: 7, pp: 6, vox: 3, comuns: 4, otros: 1 },
      respuestas: { "entra-x": true },
    });
    expect(
      (
        await submitPublicParticipacion(porra.id, okCat, "198.51.100.24", {
          kv,
          nowMs: () => before,
        })
      ).status,
    ).toBe(201);
  });

  it("aplica rate limiting por IP (429) y límite máximo de participaciones (409)", async () => {
    const kv = new MemoryPorrasKv();
    const porra = makePorra();
    await kv.set(CLAVES_PORRAS.porra(porra.id), JSON.stringify(porra));
    const before = Date.parse("2026-11-29T18:00:00.000Z");

    // Pre-poblar hasta el límite máximo de participaciones
    const entries: Record<string, string> = {};
    for (let i = 0; i < LIMITES_PORRA.participacionesMaxPorPorra; i++) {
      entries[`p-${i}`] = "{}";
    }
    await kv.hset(CLAVES_PORRAS.participaciones(porra.id), entries);

    const full = await submitPublicParticipacion(porra.id, validEspanaPayload(), "198.51.100.52", {
      kv,
      nowMs: () => before,
    });
    expect(full.ok).toBe(false);
    if (!full.ok) {
      expect(full.status).toBe(409);
      expect(full.code).toBe("llena");
    }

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
      expect(limited.code).toBe("demasiadas_peticiones");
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
      "@/lib/porras/admin-service",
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
