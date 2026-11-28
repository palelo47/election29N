import { z } from "zod";

/** Cierre oficial de las porras: 29/11/2026 a las 20:00:00 Europe/Madrid (19:00:00 UTC). */
export const PORRA_CIERRE_DEFECTO_ISO = "2026-11-29T19:00:00.000Z";

export const PORRA_MAX_PARTICIPANTES_DEFECTO = 200;
export const MAX_PUBLIC_BODY_BYTES = 4_096;

export const PUBLIC_GET_RATE_LIMIT = {
  max: 60,
  windowSeconds: 60,
} as const;

export const PUBLIC_POST_RATE_LIMIT = {
  max: 10,
  windowSeconds: 15 * 60,
} as const;

export const PORRAS_REDIS_KEYS = {
  index: "porras:index",
  item: (id: string) => `porras:item:${id}`,
  participaciones: (id: string) => `porras:participaciones:${id}`,
} as const;

export const uuidV4Schema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    "Identificador de porra no válido.",
  );

export const tipoPorraSchema = z.enum(["catalunya", "espana"]);
export type TipoPorra = z.infer<typeof tipoPorraSchema>;

export const opcionPorraSchema = z.object({
  id: z.string().min(1).max(40),
  siglas: z.string().min(1).max(32),
  nombre: z.string().min(1).max(120),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export type OpcionPorra = z.infer<typeof opcionPorraSchema>;

export const preguntaExtraSchema = z.discriminatedUnion("tipo", [
  z.object({
    id: z.string().min(1).max(40),
    tipo: z.literal("binaria"),
    enunciado: z.string().min(3).max(200),
  }),
  z.object({
    id: z.string().min(1).max(40),
    tipo: z.literal("numero"),
    enunciado: z.string().min(3).max(200),
    min: z.number().int().min(0).max(350),
    max: z.number().int().min(0).max(350),
  }),
]);

export type PreguntaExtra = z.infer<typeof preguntaExtraSchema>;

/** 5 bloques por defecto para porras de España (350 escaños). */
export const OPCIONES_ESPANA_DEFECTO: readonly OpcionPorra[] = [
  { id: "PP", siglas: "PP", nombre: "Partido Popular", color: "#0556a1" },
  { id: "PSOE", siglas: "PSOE", nombre: "PSOE", color: "#e11318" },
  { id: "VOX", siglas: "VOX", nombre: "VOX", color: "#1ec118" },
  { id: "FA", siglas: "FA", nombre: "Frente Amplio", color: "#b8d856" },
  {
    id: "REGIONALISTAS",
    siglas: "Regionalistas",
    nombre: "Partidos regionalistas y nacionalistas",
    color: "#8c8c8c",
  },
] as const;

/** 8 fuerzas por defecto para porras de Catalunya (> 1,5 % en encuestas previas; 48 escaños al Congreso). */
export const OPCIONES_CATALUNYA_DEFECTO: readonly OpcionPorra[] = [
  { id: "PSC", siglas: "PSC", nombre: "Partit dels Socialistes de Catalunya", color: "#e11318" },
  { id: "JUNTS", siglas: "JxCat", nombre: "Junts per Catalunya", color: "#00c5b3" },
  { id: "ERC", siglas: "ERC", nombre: "Esquerra Republicana de Catalunya", color: "#ff4d5a" },
  { id: "PP", siglas: "PP", nombre: "Partit Popular", color: "#0556a1" },
  { id: "VOX", siglas: "VOX", nombre: "VOX", color: "#1ec118" },
  { id: "COMUNS", siglas: "Comuns", nombre: "Comuns - Front Ampli", color: "#b8d856" },
  { id: "AC", siglas: "AC", nombre: "Aliança Catalana", color: "#0f4c81" },
  { id: "CUP", siglas: "CUP", nombre: "Candidatura d'Unitat Popular", color: "#e0c900" },
] as const;

export function getOpcionesDefecto(tipo: TipoPorra): readonly OpcionPorra[] {
  return tipo === "catalunya" ? OPCIONES_CATALUNYA_DEFECTO : OPCIONES_ESPANA_DEFECTO;
}

export function getTotalEscanosDefecto(tipo: TipoPorra): number {
  return tipo === "catalunya" ? 48 : 350;
}

/** Documento interno de una porra guardado en Upstash Redis (`porras:item:{id}`). */
export const porraAlmacenadaSchema = z.object({
  id: uuidV4Schema,
  nombre: z.string().trim().min(2).max(100),
  tipo: tipoPorraSchema,
  abierta: z.boolean().default(true),
  cierre: z.string().default(PORRA_CIERRE_DEFECTO_ISO),
  creadaEn: z.string(),
  actualizadaEn: z.string(),
  totalEscanos: z.number().int().min(1).max(350),
  opciones: z.array(opcionPorraSchema).min(2).max(20),
  preguntasExtra: z.array(preguntaExtraSchema).max(20).default([]),
  maxParticipantes: z.number().int().min(1).max(2_000).default(PORRA_MAX_PARTICIPANTES_DEFECTO),
});

export type PorraAlmacenada = z.infer<typeof porraAlmacenadaSchema>;

/**
 * Proyección pública estricta devuelta por `GET /api/porras/[id]`.
 * Nunca incluye contadores, listas de participantes ni metadatos de admin.
 */
export interface PorraPublica {
  id: string;
  nombre: string;
  tipo: TipoPorra;
  aceptaVotos: boolean;
  cierre: string;
  totalEscanos: number;
  opciones: OpcionPorra[];
  preguntasExtra: PreguntaExtra[];
}

const NO_HTML_REGEX = /^[^<>]*$/;

/** Payload público que envía un participante en `POST /api/porras/[id]`. */
export const participacionInputSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(40, "El nombre no puede superar 40 caracteres.")
      .regex(NO_HTML_REGEX, "El nombre contiene caracteres no permitidos."),
    nota: z
      .string()
      .trim()
      .max(280, "La nota no puede superar 280 caracteres.")
      .regex(NO_HTML_REGEX, "La nota contiene caracteres no permitidos.")
      .optional()
      .default(""),
    escanos: z.record(z.string().min(1).max(40), z.number().int().min(0).max(350)),
    respuestasExtra: z
      .record(z.string().min(1).max(40), z.union([z.boolean(), z.number().int().min(0).max(350)]))
      .optional()
      .default({}),
  })
  .strict();

export type ParticipacionInput = z.infer<typeof participacionInputSchema>;

/** Participación guardada en Upstash Redis (solo legible por Admin). */
export interface ParticipacionAlmacenada {
  id: string;
  porraId: string;
  nombre: string;
  nota: string;
  escanos: Record<string, number>;
  respuestasExtra: Record<string, boolean | number>;
  creadaEn: string;
}
