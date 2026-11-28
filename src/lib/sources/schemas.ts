import { z } from "zod";

export const proDefNumberSchema = z.object({
  pro: z.number(),
  def: z.number(),
});

export const proDefStringSchema = z.object({
  pro: z.string(),
  def: z.string(),
});

export const rawWebConfigSchema = z.object({
  version: z.number(),
  numeroDeFase: z.number(),
  isOpen: z.boolean(),
  source: z.enum(["pro", "def"]).default("pro"),
  polling: z.object({
    isActive: z.boolean(),
    interval_MS: z.number().positive(),
  }),
});

export type RawWebConfig = z.infer<typeof rawWebConfigSchema>;

export const rawPartidoCatalogoSchema = z.object({
  nombre: z.string(),
  siglas: z.string(),
  agrupacion: z.string(),
  color: z.string(),
});

export const rawPartidosColorAgrupSchema = z.object({
  version: z.number(),
  elecciones: z.array(
    z.object({
      eleccion: z.number(),
      convocatoria: z.record(
        z.string(),
        z.object({
          partidos: z.record(z.string(), rawPartidoCatalogoSchema),
        }),
      ),
    }),
  ),
});

export type RawPartidosColorAgrup = z.infer<typeof rawPartidosColorAgrupSchema>;

export const rawPartidoEscrutinioSchema = z.object({
  codigo: z.union([z.string(), z.number()]).transform(String),
  cargos: proDefNumberSchema.nullable().optional(),
  votos: proDefNumberSchema,
  porcentaje: proDefNumberSchema,
});

export type RawPartidoEscrutinio = z.infer<typeof rawPartidoEscrutinioSchema>;

export const rawEscrutinioSchema = z.object({
  convocatoria: z.string().nullable().optional(),
  fecha: proDefStringSchema.nullable().optional(),
  censoNocheEscrutado: proDefNumberSchema.nullable().optional(),
  mesasEscrutadas: proDefNumberSchema.nullable().optional(),
  votosValidos: proDefNumberSchema.nullable().optional(),
  votosBlancos: proDefNumberSchema.nullable().optional(),
  votosNulos: proDefNumberSchema.nullable().optional(),
  votosPartidos: proDefNumberSchema.nullable().optional(),
  votosTotales: proDefNumberSchema.nullable().optional(),
  abstencion: proDefNumberSchema.nullable().optional(),
  porcMesasEscrutadas: proDefNumberSchema.nullable().optional(),
  porcCensoNocheEscrutado: proDefNumberSchema.nullable().optional(),
  participacion: proDefNumberSchema.nullable().optional(),
  cargos: z.number().nullable().optional(),
  partidos: z.array(rawPartidoEscrutinioSchema).nullable().optional(),
  // partidoResto se valida como opcional pero nunca se suma a partidos
  partidoResto: z.unknown().optional(),
});

export type RawEscrutinio = z.infer<typeof rawEscrutinioSchema>;

export const rawScopeIdSchema = z.object({
  scopeId: z.string(),
  eleccion: z.number(),
});

export const rawScopeSchema = z.object({
  id: rawScopeIdSchema,
  codigo: z.string().optional().default(""),
  nombre: z.string(),
  nivel: z.number().optional(),
  convocatoria: z.string().optional().default("11-26"),
  escrutinio: rawEscrutinioSchema,
  escrutinioAnt: z.array(rawEscrutinioSchema).nullable().optional(),
});

export type RawScope = z.infer<typeof rawScopeSchema>;

export const rawMapaItemSchema = z.object({
  id: rawScopeIdSchema,
  codigo: z.string().optional().default(""),
  nombre: z.string(),
  nivel: z.number().optional(),
  escrutinio: rawEscrutinioSchema.extend({
    escrutinioAnt: z.array(rawEscrutinioSchema).nullable().optional(),
  }),
  escrutinioAnt: z.array(rawEscrutinioSchema).nullable().optional(),
});

export type RawMapaItem = z.infer<typeof rawMapaItemSchema>;

export const rawScopeDataResponseSchema = z.object({
  scope: rawScopeSchema,
  mapa: z.array(rawMapaItemSchema).nullable().optional().default([]),
});

export type RawScopeDataResponse = z.infer<typeof rawScopeDataResponseSchema>;
