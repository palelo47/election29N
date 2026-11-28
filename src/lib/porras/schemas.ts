import { z } from "zod";
import {
  CIERRE_POR_DEFECTO,
  CLAVES_PORRAS,
  LIMITES_PORRA,
  type Participacion,
  type Porra,
  type PreguntaExtra,
  type TipoPorra,
} from "./types";

export const MAX_PUBLIC_BODY_BYTES = 4_096;

export const PUBLIC_GET_RATE_LIMIT = {
  max: 60,
  windowSeconds: 60,
} as const;

export const PUBLIC_POST_RATE_LIMIT = {
  max: 10,
  windowSeconds: 15 * 60,
} as const;

export const PORRAS_REDIS_KEYS = CLAVES_PORRAS;

export const uuidV4Schema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    "Identificador de porra no válido.",
  );

export const tipoPorraSchema = z.enum(["espana", "catalunya"]);

const NO_HTML_REGEX = /^[^<>]*$/;

export const preguntaExtraSchema: z.ZodType<PreguntaExtra> = z.object({
  id: z.string().min(1).max(40),
  tipo: z.enum(["binaria", "corta"]),
  enunciado: z.string().trim().min(3).max(200).regex(NO_HTML_REGEX),
  obligatoria: z.boolean(),
});

const isoDateStringSchema = z
  .string()
  .refine((val) => Number.isFinite(Date.parse(val)), "Fecha de cierre no válida.");

/** Documento `Porra` guardado en Upstash Redis (`porras:porra:{id}`). */
export const porraSchema: z.ZodType<Porra> = z.object({
  id: uuidV4Schema,
  nombre: z.string().trim().min(2).max(LIMITES_PORRA.nombrePorraMax),
  tipo: tipoPorraSchema,
  cierre: isoDateStringSchema.default(CIERRE_POR_DEFECTO),
  cerradaManualmente: z.boolean().default(false),
  preguntas: z.array(preguntaExtraSchema).max(LIMITES_PORRA.preguntasExtraMax).default([]),
  creadaEn: isoDateStringSchema,
  actualizadaEn: isoDateStringSchema,
});

/** Documento `Participacion` guardado en Upstash Redis (`porras:porra:{id}:participaciones`). */
export const participacionSchema: z.ZodType<Participacion> = z.object({
  id: uuidV4Schema,
  porraId: uuidV4Schema,
  nombre: z
    .string()
    .trim()
    .min(LIMITES_PORRA.nombreParticipanteMin)
    .max(LIMITES_PORRA.nombreParticipanteMax),
  nota: z.string().trim().max(LIMITES_PORRA.notaMax),
  escanos: z.record(z.string().min(1).max(40), z.number().int().min(0).max(350)),
  respuestas: z.record(
    z.string().min(1).max(40),
    z.union([z.boolean(), z.string().max(LIMITES_PORRA.respuestaCortaMax)]),
  ),
  creadaEn: isoDateStringSchema,
});

/** Payload público que envía un participante en `POST /api/porras/[id]`. */
export const participacionInputSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(
        LIMITES_PORRA.nombreParticipanteMin,
        `El nombre debe tener al menos ${LIMITES_PORRA.nombreParticipanteMin} caracteres.`,
      )
      .max(
        LIMITES_PORRA.nombreParticipanteMax,
        `El nombre no puede superar ${LIMITES_PORRA.nombreParticipanteMax} caracteres.`,
      )
      .regex(NO_HTML_REGEX, "El nombre contiene caracteres no permitidos."),
    nota: z
      .string()
      .trim()
      .max(LIMITES_PORRA.notaMax, `La nota no puede superar ${LIMITES_PORRA.notaMax} caracteres.`)
      .regex(NO_HTML_REGEX, "La nota contiene caracteres no permitidos.")
      .optional()
      .default(""),
    escanos: z.record(z.string().min(1).max(40), z.number().int().min(0).max(350)),
    respuestas: z
      .record(
        z.string().min(1).max(40),
        z.union([
          z.boolean(),
          z.string().trim().max(LIMITES_PORRA.respuestaCortaMax).regex(NO_HTML_REGEX),
        ]),
      )
      .optional()
      .default({}),
  })
  .strict();

export type ParticipacionInput = z.infer<typeof participacionInputSchema>;

/** Payload de alta desde `/porras/admin` (`POST /api/porras/admin/porras`). */
export const crearPorraAdminSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(
        LIMITES_PORRA.nombrePorraMax,
        `El nombre no puede superar ${LIMITES_PORRA.nombrePorraMax} caracteres.`,
      )
      .regex(NO_HTML_REGEX, "El nombre contiene caracteres no permitidos."),
    tipo: tipoPorraSchema,
    cierre: isoDateStringSchema.optional(),
    cerradaManualmente: z.boolean().optional(),
    preguntas: z.array(preguntaExtraSchema).max(LIMITES_PORRA.preguntasExtraMax).optional(),
  })
  .strict();

/** Payload de edición desde `/porras/admin` (`PATCH /api/porras/admin/porras/[id]`). */
export const editarPorraAdminSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(
        LIMITES_PORRA.nombrePorraMax,
        `El nombre no puede superar ${LIMITES_PORRA.nombrePorraMax} caracteres.`,
      )
      .regex(NO_HTML_REGEX, "El nombre contiene caracteres no permitidos.")
      .optional(),
    tipo: tipoPorraSchema.optional(),
    cierre: isoDateStringSchema.optional(),
    cerradaManualmente: z.boolean().optional(),
    preguntas: z.array(preguntaExtraSchema).max(LIMITES_PORRA.preguntasExtraMax).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.nombre !== undefined ||
      data.tipo !== undefined ||
      data.cierre !== undefined ||
      data.cerradaManualmente !== undefined ||
      data.preguntas !== undefined,
    "Indica al menos un campo para actualizar.",
  );

export type CrearPorraAdminInput = z.infer<typeof crearPorraAdminSchema>;
export type EditarPorraAdminInput = z.infer<typeof editarPorraAdminSchema>;
export type { TipoPorra };
