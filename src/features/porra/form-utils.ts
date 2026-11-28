import {
  LIMITES_PORRA,
  type ErrorParticipacion,
  type NuevaParticipacion,
  type PorraPublica,
  type RespuestaExtra,
} from "@/lib/porras/types";

const ZONA_MADRID = "Europe/Madrid";

const fmtHoraCierre = new Intl.DateTimeFormat("es-ES", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: ZONA_MADRID,
});

const fmtFechaCierre = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "long",
  timeZone: ZONA_MADRID,
});

/**
 * Formatea la hora de cierre en hora peninsular: "20:00 del 29 de noviembre".
 */
export function formatCierrePorra(cierreIso: string): string {
  const fecha = new Date(cierreIso);
  if (Number.isNaN(fecha.getTime())) {
    return "las 20:00 del 29 de noviembre";
  }
  return `${fmtHoraCierre.format(fecha)} del ${fmtFechaCierre.format(fecha)}`;
}

/** Suma los escaños de las opciones definidas en la porra pública. */
export function sumarEscanos(
  porra: Pick<PorraPublica, "opciones">,
  escanos: Record<string, number>,
): number {
  return porra.opciones.reduce((acc, op) => acc + (escanos[op.id] ?? 0), 0);
}

export interface EstadoValidacionFormulario {
  valido: boolean;
  sumaEscanos: number;
  errores: Record<string, string>;
}

/** Valida los campos del formulario en cliente siguiendo los límites de `LIMITES_PORRA`. */
export function validarFormularioPorra(
  porra: PorraPublica,
  datos: {
    nombre: string;
    nota: string;
    escanos: Record<string, number>;
    respuestas: Record<string, RespuestaExtra>;
  },
): EstadoValidacionFormulario {
  const errores: Record<string, string> = {};
  const nombreLimpio = datos.nombre.trim();

  if (nombreLimpio.length < LIMITES_PORRA.nombreParticipanteMin) {
    errores.nombre = `Escribe al menos ${LIMITES_PORRA.nombreParticipanteMin} caracteres.`;
  } else if (nombreLimpio.length > LIMITES_PORRA.nombreParticipanteMax) {
    errores.nombre = `Máximo ${LIMITES_PORRA.nombreParticipanteMax} caracteres.`;
  }

  const notaLimpia = datos.nota.trim();
  if (notaLimpia.length > LIMITES_PORRA.notaMax) {
    errores.nota = `Máximo ${LIMITES_PORRA.notaMax} caracteres.`;
  }

  const suma = sumarEscanos(porra, datos.escanos);
  if (suma !== porra.escanosTotales) {
    errores.escanos = `Los escaños deben sumar exactamente ${porra.escanosTotales}.`;
  }

  for (const pregunta of porra.preguntas) {
    const resp = datos.respuestas[pregunta.id];
    if (pregunta.tipo === "binaria") {
      if (pregunta.obligatoria && typeof resp !== "boolean") {
        errores[`respuestas.${pregunta.id}`] = "Elige sí o no.";
      }
    } else {
      const texto = typeof resp === "string" ? resp.trim() : "";
      if (pregunta.obligatoria && texto.length === 0) {
        errores[`respuestas.${pregunta.id}`] = "Esta respuesta es obligatoria.";
      } else if (texto.length > LIMITES_PORRA.respuestaCortaMax) {
        errores[`respuestas.${pregunta.id}`] =
          `Máximo ${LIMITES_PORRA.respuestaCortaMax} caracteres.`;
      }
    }
  }

  return {
    valido: Object.keys(errores).length === 0,
    sumaEscanos: suma,
    errores,
  };
}

/** Construye el payload limpio para `POST /api/porras/[id]`. */
export function construirPayloadParticipacion(
  porra: PorraPublica,
  datos: {
    nombre: string;
    nota: string;
    escanos: Record<string, number>;
    respuestas: Record<string, RespuestaExtra>;
  },
): NuevaParticipacion {
  const escanos: Record<string, number> = {};
  for (const op of porra.opciones) {
    const raw = datos.escanos[op.id] ?? 0;
    escanos[op.id] = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
  }

  const respuestas: Record<string, RespuestaExtra> = {};
  for (const pregunta of porra.preguntas) {
    const resp = datos.respuestas[pregunta.id];
    if (pregunta.tipo === "binaria" && typeof resp === "boolean") {
      respuestas[pregunta.id] = resp;
    } else if (pregunta.tipo === "corta" && typeof resp === "string") {
      const trimmed = resp.trim();
      if (trimmed.length > 0) respuestas[pregunta.id] = trimmed;
    }
  }

  return {
    nombre: datos.nombre.trim(),
    nota: datos.nota.trim(),
    escanos,
    ...(Object.keys(respuestas).length > 0 ? { respuestas } : {}),
  };
}

export type AccionErrorEnvio =
  | { tipo: "no_encontrada" }
  | { tipo: "cerrada" }
  | { tipo: "llena" }
  | { tipo: "rate_limit"; mensaje: string }
  | { tipo: "validacion"; campos: Record<string, string>; mensaje: string }
  | { tipo: "red"; mensaje: string };

/** Traduce las respuestas de error de `POST /api/porras/[id]` a estados de interfaz. */
export function mapearErrorParticipacion(
  status: number,
  body: {
    error?: ErrorParticipacion | string;
    mensaje?: string;
    campos?: Record<string, string>;
  } | null,
): AccionErrorEnvio {
  const code = body?.error;

  if (status === 404 || code === "no_encontrada") {
    return { tipo: "no_encontrada" };
  }
  if (code === "cerrada") {
    return { tipo: "cerrada" };
  }
  if (code === "llena") {
    return { tipo: "llena" };
  }
  if (status === 429 || code === "demasiadas_peticiones") {
    return {
      tipo: "rate_limit",
      mensaje: body?.mensaje ?? "Espera unos minutos antes de volver a intentarlo.",
    };
  }
  if (status === 400 || status === 413 || code === "invalida") {
    return {
      tipo: "validacion",
      campos: body?.campos ?? {},
      mensaje: body?.mensaje ?? "Revisa los datos del formulario antes de enviar.",
    };
  }
  return {
    tipo: "red",
    mensaje:
      body?.mensaje ??
      "No se ha podido enviar tu participación. Tus datos siguen aquí para que puedas reintentarlo.",
  };
}
