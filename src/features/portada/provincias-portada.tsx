"use client";

import { useCallback, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { MapaProvinciasLive } from "@/features/mapa";
import type { EstadoEnDirecto, ResumenEnDirecto } from "@/lib/sources/types";
import { DetalleProvincia, type ProvinciaElegida } from "./detalle-provincia";
import { PARAMETRO_PROVINCIA } from "./parametros";

export { PARAMETRO_PROVINCIA };

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}

/**
 * Mapa de provincias + detalle de provincia con el estado en la URL (?provincia=<código INE>):
 * el enlace se puede compartir y «atrás» cierra el detalle. Lee el resumen y el estado de la
 * caché compartida de TanStack Query (no hace peticiones propias).
 */
export function ProvinciasPortada() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const codigo = params.get(PARAMETRO_PROVINCIA);
  const abiertoPorNosotros = useRef(false);

  // Solo leen la caché que llenan la cabecera y el mapa (enabled: false: no piden nada).
  const { data: resumen } = useQuery<ResumenEnDirecto>({
    queryKey: ["live", "resumen", "congreso"],
    queryFn: () => fetchJson<ResumenEnDirecto>("/api/live/resumen?e=congreso"),
    enabled: false,
  });
  const { data: estado } = useQuery<EstadoEnDirecto>({
    queryKey: ["live", "estado"],
    queryFn: () => fetchJson<EstadoEnDirecto>("/api/live/estado"),
    enabled: false,
  });

  const circ = codigo ? resumen?.circunscripciones.find((c) => c.codigo === codigo) : undefined;
  const provincia: ProvinciaElegida | null = circ
    ? {
        ambitoId: circ.ambitoId,
        codigo: circ.codigo,
        nombre: circ.nombre,
        escanosEnJuego: circ.escanosEnJuego,
      }
    : null;

  const abrir = useCallback(
    (p: { codigo: string }) => {
      const siguiente = new URLSearchParams(params.toString());
      siguiente.set(PARAMETRO_PROVINCIA, p.codigo);
      abiertoPorNosotros.current = true;
      router.push(`${pathname}?${siguiente.toString()}`, { scroll: false });
    },
    [params, pathname, router],
  );

  const cerrar = useCallback(() => {
    if (abiertoPorNosotros.current) {
      abiertoPorNosotros.current = false;
      router.back();
      return;
    }
    const siguiente = new URLSearchParams(params.toString());
    siguiente.delete(PARAMETRO_PROVINCIA);
    const q = siguiente.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  return (
    <>
      <MapaProvinciasLive
        provinciaSeleccionadaId={circ?.ambitoId ?? null}
        onSeleccionarProvincia={abrir}
      />
      <DetalleProvincia provincia={provincia} pollMs={estado?.pollMs ?? 30_000} onCerrar={cerrar} />
    </>
  );
}
