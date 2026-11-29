/**
 * Clasificación pública de una porra: la que ve cualquiera con el enlace en
 * `/porras/[id]/clasificacion`, sin sesión de admin.
 *
 * - Mientras la porra está abierta no se publica nada de las apuestas: con la clasificación a la
 *   vista se podrían copiar las de los demás antes del cierre.
 * - Una vez cerrada (o finalizada), la misma clasificación que ve el admin, sin las notas
 *   («Solo la verá quien organiza la porra») ni los identificadores internos.
 */

import { getPorraDetalleAdmin } from "./admin-service";
import {
  getClasificacionPorraAdmin,
  readFinalPorra,
  type ClasificacionDeps,
} from "./clasificacion-service";
import { getPorrasKv } from "./redis";
import type { ClasificacionPorraAdmin, TipoPorra } from "./types";

export type ClasificacionPublica =
  | {
      estado: "abierta";
      porra: { nombre: string; tipo: TipoPorra; cierre: string };
      participantes: number;
    }
  | { estado: "visible"; datos: ClasificacionPorraAdmin };

/** Quita lo que no debe salir del panel de admin: notas e ids de participación. */
export function sanitizarClasificacion(datos: ClasificacionPorraAdmin): ClasificacionPorraAdmin {
  if (!datos.clasificacion) return datos;
  return {
    ...datos,
    clasificacion: {
      ...datos.clasificacion,
      filas: datos.clasificacion.filas.map((fila, i) => ({
        ...fila,
        participacionId: `p${i + 1}`,
        nota: "",
      })),
    },
  };
}

/** null si la porra no existe (o el id no es un UUID v4). */
export async function getClasificacionPorraPublica(
  id: string,
  deps: ClasificacionDeps = {},
): Promise<ClasificacionPublica | null> {
  const kv = deps.kv ?? getPorrasKv(deps.env);
  const detalle = await getPorraDetalleAdmin(id, { ...deps, kv });
  if (!detalle) return null;

  if (detalle.abierta && !(await readFinalPorra(kv, detalle.porra.id))) {
    return {
      estado: "abierta",
      porra: {
        nombre: detalle.porra.nombre,
        tipo: detalle.porra.tipo,
        cierre: detalle.porra.cierre,
      },
      participantes: detalle.participantes,
    };
  }

  const datos = await getClasificacionPorraAdmin(id, { ...deps, kv });
  if (!datos) return null;
  return { estado: "visible", datos: sanitizarClasificacion(datos) };
}
