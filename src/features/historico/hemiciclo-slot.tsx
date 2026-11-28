"use client";

import { Tarjeta } from "@/components/ui";
import type { LinajePartido, ResultadoConvocatoria } from "@/lib/historico/types";
import { TablaPartidos } from "./tabla-partidos";

export interface HemicicloSlotProps {
  convocatoria: ResultadoConvocatoria;
  anterior: ResultadoConvocatoria | null;
  linajes: Readonly<Record<string, LinajePartido>>;
}

/**
 * Sección principal de escaños en el Congreso.
 * En HI-04 muestra la tabla accesible completa; HI-05 enchufa aquí el hemiciclo ECharts
 * con conmutador «Como en YYYY» / «Agrupado como hoy» y botón «Ver tabla».
 */
export function HemicicloSlot({ convocatoria, anterior, linajes }: HemicicloSlotProps) {
  return (
    <Tarjeta titulo="Escaños en el Congreso" className="h-full">
      <TablaPartidos convocatoria={convocatoria} anterior={anterior} linajes={linajes} />
    </Tarjeta>
  );
}
