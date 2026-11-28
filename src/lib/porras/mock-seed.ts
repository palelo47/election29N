import { isMockDataEnabled } from "@/lib/mock-mode";
import type { PorrasKv } from "./redis";
import { CIERRE_POR_DEFECTO, CLAVES_PORRAS, type Participacion, type Porra } from "./types";

const MOCK_SEED_SENTINEL_KEY = "porras:mock:seeded:v1";

export const MOCK_PORRA_IDS = {
  espanaAbierta: "11111111-1111-4111-8111-111111111111",
  catalunyaAbierta: "22222222-2222-4222-8222-222222222222",
  espanaCerrada: "33333333-3333-4333-8333-333333333333",
} as const;

export interface MockPorraSeedItem {
  porra: Porra;
  participaciones: Participacion[];
}

export const MOCK_PORRAS_SEED: readonly MockPorraSeedItem[] = [
  {
    porra: {
      id: MOCK_PORRA_IDS.espanaAbierta,
      nombre: "Porra de la oficina · España",
      tipo: "espana",
      cierre: CIERRE_POR_DEFECTO,
      cerradaManualmente: false,
      preguntas: [],
      creadaEn: "2026-11-28T09:00:00.000Z",
      actualizadaEn: "2026-11-28T09:00:00.000Z",
    },
    participaciones: [
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
        porraId: MOCK_PORRA_IDS.espanaAbierta,
        nombre: "Marta",
        nota: "Ojo con los restos en Madrid y Barcelona.",
        escanos: { pp: 141, psoe: 118, vox: 36, fa: 22, regionalistas: 33 },
        respuestas: {},
        creadaEn: "2026-11-28T10:15:00.000Z",
      },
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
        porraId: MOCK_PORRA_IDS.espanaAbierta,
        nombre: "Carlos",
        nota: "Se decide por dos escaños.",
        escanos: { pp: 136, psoe: 124, vox: 34, fa: 24, regionalistas: 32 },
        respuestas: {},
        creadaEn: "2026-11-28T10:42:00.000Z",
      },
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3",
        porraId: MOCK_PORRA_IDS.espanaAbierta,
        nombre: "Lucía",
        nota: "",
        escanos: { pp: 145, psoe: 112, vox: 40, fa: 19, regionalistas: 34 },
        respuestas: {},
        creadaEn: "2026-11-28T11:05:00.000Z",
      },
      // PR-15: con la simulación al 100 % (PP+VOX = 169), Nuria clava el bloque de la derecha
      // e Iker y Sara empatan en todo (misma apuesta y misma hora), así que comparten puesto.
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4",
        porraId: MOCK_PORRA_IDS.espanaAbierta,
        nombre: "Nuria",
        nota: "La derecha se queda en 169.",
        escanos: { pp: 140, psoe: 118, vox: 29, fa: 30, regionalistas: 33 },
        respuestas: {},
        creadaEn: "2026-11-28T11:30:00.000Z",
      },
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5",
        porraId: MOCK_PORRA_IDS.espanaAbierta,
        nombre: "Iker",
        nota: "Lo mismo que Sara.",
        escanos: { pp: 130, psoe: 125, vox: 40, fa: 25, regionalistas: 30 },
        respuestas: {},
        creadaEn: "2026-11-28T12:00:00.000Z",
      },
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6",
        porraId: MOCK_PORRA_IDS.espanaAbierta,
        nombre: "Sara",
        nota: "Lo mismo que Iker.",
        escanos: { pp: 130, psoe: 125, vox: 40, fa: 25, regionalistas: 30 },
        respuestas: {},
        creadaEn: "2026-11-28T12:00:00.000Z",
      },
    ],
  },
  {
    porra: {
      id: MOCK_PORRA_IDS.catalunyaAbierta,
      nombre: "Porra del grup · Catalunya",
      tipo: "catalunya",
      cierre: CIERRE_POR_DEFECTO,
      cerradaManualmente: false,
      preguntas: [],
      creadaEn: "2026-11-28T09:30:00.000Z",
      actualizadaEn: "2026-11-28T09:30:00.000Z",
    },
    participaciones: [
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
        porraId: MOCK_PORRA_IDS.catalunyaAbierta,
        nombre: "Jordi",
        nota: "PSC primer clar, lluita pel segon lloc.",
        escanos: { psc: 17, erc: 10, junts: 6, pp: 6, vox: 5, comuns: 4, otros: 0 },
        respuestas: {},
        creadaEn: "2026-11-28T10:20:00.000Z",
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
        porraId: MOCK_PORRA_IDS.catalunyaAbierta,
        nombre: "Laia",
        nota: "Girona i Lleida decidiran un escó.",
        escanos: { psc: 16, erc: 11, junts: 7, pp: 5, vox: 5, comuns: 4, otros: 0 },
        respuestas: {},
        creadaEn: "2026-11-28T10:55:00.000Z",
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3",
        porraId: MOCK_PORRA_IDS.catalunyaAbierta,
        nombre: "Marc",
        nota: "",
        escanos: { psc: 15, erc: 10, junts: 6, pp: 7, vox: 6, comuns: 3, otros: 1 },
        respuestas: {},
        creadaEn: "2026-11-28T11:20:00.000Z",
      },
    ],
  },
  {
    porra: {
      id: MOCK_PORRA_IDS.espanaCerrada,
      nombre: "Porra de prueba cerrada",
      tipo: "espana",
      cierre: CIERRE_POR_DEFECTO,
      cerradaManualmente: true,
      preguntas: [],
      creadaEn: "2026-11-28T08:00:00.000Z",
      actualizadaEn: "2026-11-28T08:30:00.000Z",
    },
    participaciones: [
      {
        id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
        porraId: MOCK_PORRA_IDS.espanaCerrada,
        nombre: "Elena",
        nota: "Cerrada antes de tiempo para probar el estado.",
        escanos: { pp: 138, psoe: 120, vox: 35, fa: 23, regionalistas: 34 },
        respuestas: {},
        creadaEn: "2026-11-28T08:15:00.000Z",
      },
      {
        id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2",
        porraId: MOCK_PORRA_IDS.espanaCerrada,
        nombre: "David",
        nota: "",
        escanos: { pp: 134, psoe: 123, vox: 33, fa: 26, regionalistas: 34 },
        respuestas: {},
        creadaEn: "2026-11-28T08:22:00.000Z",
      },
    ],
  },
];

/**
 * Solo permite el seed en modo mock local (`ELECTION_MOCK_DATA=true`) y sin credenciales
 * reales de Upstash Redis. Garantiza aislamiento total frente a entornos con Redis real.
 */
export function shouldSeedPorrasMock(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!isMockDataEnabled(env)) return false;
  const hasRedisCreds = Boolean(
    env.KV_REST_API_URL?.trim() ||
    env.KV_REST_API_TOKEN?.trim() ||
    env.UPSTASH_REDIS_REST_URL?.trim() ||
    env.UPSTASH_REDIS_REST_TOKEN?.trim(),
  );
  return !hasRedisCreds;
}

/**
 * Versión síncrona e idempotente para poblar `MemoryPorrasKv` al instanciarlo sin carreras.
 */
export function seedMockPorrasSync(
  kv: PorrasKv,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!kv.isInMemory || !kv.getSync || !kv.setSync || !kv.zaddSync || !kv.hsetSync) return false;
  if (!shouldSeedPorrasMock(env)) return false;

  if (kv.getSync(MOCK_SEED_SENTINEL_KEY) === "1") return false;

  for (const { porra, participaciones } of MOCK_PORRAS_SEED) {
    kv.setSync(CLAVES_PORRAS.porra(porra.id), JSON.stringify(porra));
    kv.zaddSync(CLAVES_PORRAS.indice, Date.parse(porra.creadaEn), porra.id);

    if (participaciones.length > 0) {
      const fields: Record<string, string> = {};
      for (const part of participaciones) {
        fields[part.id] = JSON.stringify(part);
      }
      kv.hsetSync(CLAVES_PORRAS.participaciones(porra.id), fields);
    }
  }

  kv.setSync(MOCK_SEED_SENTINEL_KEY, "1");
  return true;
}

/**
 * Puebla `MemoryPorrasKv` con porras y participaciones de ejemplo de forma idempotente.
 * Nunca escribe si el almacén no es `MemoryPorrasKv` o si ya se ejecutó previamente.
 */
export async function seedMockPorras(
  kv: PorrasKv,
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  return seedMockPorrasSync(kv, env);
}
