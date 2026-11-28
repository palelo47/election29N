import { z } from "zod";
import type { CatalogoLinajes, IndiceHistorico, ResultadoConvocatoria } from "./types";

export const IdConvocatoriaSchema = z.string().regex(/^\d{2}-\d{2}$/, "Formato esperado MM-AA");

export const OrigenEvolucionSchema = z.enum(["real", "reconstruida_municipal", "no_disponible"]);

export const TipoRelacionLinajeSchema = z.enum([
  "continuidad",
  "rebranding",
  "alianza",
  "escision_o_reagrup",
  "sin_equivalente",
]);

export const ConvocatoriaIndiceSchema = z.object({
  id: IdConvocatoriaSchema,
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  etiquetaCorta: z.string().min(1),
  anio: z.string().regex(/^\d{4}$/),
  titulo: z.string().min(1),
  fichero: z.string().regex(/^\d{2}-\d{2}\.json$/),
  origenEvolucion: OrigenEvolucionSchema,
});

export const IndiceHistoricoSchema: z.ZodType<IndiceHistorico> = z.object({
  convocatorias: z.array(ConvocatoriaIndiceSchema).min(1),
});

export const LinajePartidoSchema = z.object({
  partidoId: z.string().min(1),
  siglas: z.string().min(1),
  nombre: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  ordenHemiciclo: z.number().int().nonnegative(),
  relacion2026: z.object({
    tipo: TipoRelacionLinajeSchema,
    agrupaciones2026: z.array(z.string().min(1)),
    etiquetaCorta: z.string().min(1),
    detalle: z.string().optional(),
  }),
});

export const CatalogoLinajesSchema: z.ZodType<CatalogoLinajes> = z.object({
  convocatoriaReferencia: IdConvocatoriaSchema,
  partidos: z.record(z.string(), LinajePartidoSchema),
});

export const TotalesConvocatoriaSchema = z.object({
  censo: z.number().int().nonnegative(),
  mesas: z.number().int().nonnegative().optional(),
  votosValidos: z.number().int().nonnegative(),
  votosBlancos: z.number().int().nonnegative(),
  votosNulos: z.number().int().nonnegative(),
  votosCandidaturas: z.number().int().nonnegative(),
  abstencion: z.number().int().nonnegative(),
  participacion: z.number().min(0).max(100),
});

export const ResultadoPartidoHistoricoSchema = z.object({
  partidoId: z.string().min(1),
  votos: z.number().int().nonnegative(),
  porcentaje: z.number().min(0).max(100),
  escanos: z.number().int().nonnegative(),
});

export const CircunscripcionHistoricaSchema = z.object({
  ambitoId: z.string().min(1),
  codigo: z.string().regex(/^\d{2}$/),
  nombre: z.string().min(1),
  escanosEnJuego: z.number().int().positive(),
  participacion: z.number().min(0).max(100),
  votosValidos: z.number().int().nonnegative(),
  escanos: z.record(z.string(), z.number().int().positive()),
  ganador: z.string().min(1),
  partidos: z.array(ResultadoPartidoHistoricoSchema).min(1),
});

export const PuntoEvolucionSchema = z.object({
  porcEscrutado: z.number().min(0).max(100),
  hora: z.string().optional(),
  escanos: z.record(z.string(), z.number().int().nonnegative()),
});

export const EvolucionEscrutinioSchema = z.object({
  origen: OrigenEvolucionSchema,
  notaMetodologica: z.string().min(1),
  puntos: z.array(PuntoEvolucionSchema),
});

export const ResultadoConvocatoriaSchema: z.ZodType<ResultadoConvocatoria> = z
  .object({
    id: IdConvocatoriaSchema,
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    titulo: z.string().min(1),
    fuente: z.string().min(1),
    totalEscanos: z.literal(350),
    totales: TotalesConvocatoriaSchema,
    partidos: z.array(ResultadoPartidoHistoricoSchema).min(1),
    circunscripciones: z.array(CircunscripcionHistoricaSchema).length(52),
    evolucion: EvolucionEscrutinioSchema,
    anterior: IdConvocatoriaSchema.nullable(),
  })
  .superRefine((data, ctx) => {
    const sumNac = data.partidos.reduce((s, p) => s + p.escanos, 0);
    if (sumNac !== 350) {
      ctx.addIssue({
        code: "custom",
        message: `Los escaños nacionales suman ${sumNac}, esperados 350.`,
        path: ["partidos"],
      });
    }
    const sumProv = data.circunscripciones.reduce(
      (s, c) => s + Object.values(c.escanos).reduce((a, b) => a + b, 0),
      0,
    );
    if (sumProv !== 350) {
      ctx.addIssue({
        code: "custom",
        message: `Los escaños provinciales suman ${sumProv}, esperados 350.`,
        path: ["circunscripciones"],
      });
    }
  });
