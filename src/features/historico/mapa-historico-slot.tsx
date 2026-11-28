"use client";

import { useCallback, useMemo, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MapaProvincias } from "@/features/mapa";
import type {
  ConvocatoriaIndice,
  LinajePartido,
  ResultadoConvocatoria,
} from "@/lib/historico/types";
import { DetalleProvinciaHistorico } from "./detalle-provincia-historico";
import {
  adaptarCircunscripcionesParaMapa,
  construirDetalleProvinciaHistorica,
  construirMetaPartidosHistoricos,
  etiquetaConvocatoriaAnterior,
} from "./mapa-historico-utils";

export const PARAMETRO_PROVINCIA_HISTORICO = "provincia";

export interface MapaHistoricoSlotProps {
  convocatoria: ResultadoConvocatoria;
  anterior: ResultadoConvocatoria | null;
  indice: readonly ConvocatoriaIndice[];
  linajes: Readonly<Record<string, LinajePartido>>;
}

/**
 * Mapa interactivo de resultados por provincia en `/historico` (HI-07):
 * reutiliza `MapaProvincias` con su alternativa en tabla y abre `DetalleProvinciaHistorico`
 * sincronizado con `?provincia=<código INE>` para compartir enlaces y cerrar con «atrás».
 */
export function MapaHistoricoSlot({
  convocatoria,
  anterior,
  indice,
  linajes,
}: MapaHistoricoSlotProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const codigoSeleccionado = searchParams.get(PARAMETRO_PROVINCIA_HISTORICO);
  const abiertoPorNosotros = useRef(false);

  const metasPartidos = useMemo(() => construirMetaPartidosHistoricos(linajes), [linajes]);
  const circunscripcionesMapa = useMemo(
    () => adaptarCircunscripcionesParaMapa(convocatoria),
    [convocatoria],
  );

  const detalleProvincia = useMemo(
    () =>
      codigoSeleccionado
        ? construirDetalleProvinciaHistorica(convocatoria, anterior, codigoSeleccionado, linajes)
        : null,
    [convocatoria, anterior, codigoSeleccionado, linajes],
  );

  const etiquetaAnterior = useMemo(
    () => etiquetaConvocatoriaAnterior(anterior, indice),
    [anterior, indice],
  );

  const abrirProvincia = useCallback(
    (provincia: { codigo: string }) => {
      const siguiente = new URLSearchParams(searchParams.toString());
      siguiente.set(PARAMETRO_PROVINCIA_HISTORICO, provincia.codigo);
      abiertoPorNosotros.current = true;
      router.push(`${pathname}?${siguiente.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const cerrarProvincia = useCallback(() => {
    if (abiertoPorNosotros.current) {
      abiertoPorNosotros.current = false;
      router.back();
      return;
    }
    const siguiente = new URLSearchParams(searchParams.toString());
    siguiente.delete(PARAMETRO_PROVINCIA_HISTORICO);
    const qs = siguiente.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  return (
    <>
      <MapaProvincias
        titulo="Resultados por provincia"
        circunscripciones={circunscripcionesMapa}
        partidos={metasPartidos}
        provinciaSeleccionadaId={detalleProvincia?.ambitoId ?? null}
        onSeleccionarProvincia={abrirProvincia}
        ariaLabelVerTabla="Ver provincias en tabla"
        ariaLabelVerMapa="Ver mapa de provincias"
        columnaFinalTabla="participacion"
        mostrarSinDatosEnLeyenda={false}
        pie={`Color: partido con más escaños en la provincia en ${convocatoria.titulo} (si empatan, el más votado). Pulsa una provincia para ver su detalle. Fuente: ${convocatoria.fuente}.`}
      />
      <DetalleProvinciaHistorico
        detalle={detalleProvincia}
        tituloConvocatoria={convocatoria.titulo}
        etiquetaAnterior={etiquetaAnterior}
        fuente={convocatoria.fuente}
        onCerrar={cerrarProvincia}
      />
    </>
  );
}
