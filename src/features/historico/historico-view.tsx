"use client";

import { useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Cargando, EstadoError, EstadoVacio } from "@/components/ui";
import type {
  CatalogoLinajes,
  IdConvocatoria,
  IndiceHistorico,
  ResultadoConvocatoria,
} from "@/lib/historico/types";
import { DatosConvocatoria } from "./datos-convocatoria";
import { EvolucionSlot } from "./evolucion-slot";
import { HemicicloSlot } from "./hemiciclo-slot";
import { resolverConvocatoriaInicial } from "./historico-utils";
import { MapaHistoricoSlot } from "./mapa-historico-slot";
import { SelectorConvocatoria } from "./selector-convocatoria";

export interface PayloadConvocatoria {
  convocatoria: ResultadoConvocatoria;
  anterior: ResultadoConvocatoria | null;
}

interface HistoricoViewProps {
  indice: IndiceHistorico;
  linajes: CatalogoLinajes;
  eleccionInicial: IdConvocatoria;
  datosIniciales: PayloadConvocatoria;
}

async function fetchConvocatoria(id: IdConvocatoria): Promise<PayloadConvocatoria> {
  const res = await fetch(`/api/historico/${encodeURIComponent(id)}`);
  if (!res.ok) {
    throw new Error(`No se pudo cargar la convocatoria ${id} (HTTP ${res.status}).`);
  }
  return (await res.json()) as PayloadConvocatoria;
}

export function HistoricoView({
  indice,
  linajes,
  eleccionInicial,
  datosIniciales,
}: HistoricoViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const eleccionActiva = useMemo(
    () => resolverConvocatoriaInicial(searchParams.get("eleccion"), indice.convocatorias),
    [searchParams, indice.convocatorias],
  );

  const metaActiva = useMemo(
    () => indice.convocatorias.find((c) => c.id === eleccionActiva) ?? indice.convocatorias[0],
    [indice.convocatorias, eleccionActiva],
  );

  const { data, isPending, isError, error, refetch } = useQuery<PayloadConvocatoria>({
    queryKey: ["historico", eleccionActiva],
    queryFn: () => fetchConvocatoria(eleccionActiva),
    initialData: eleccionActiva === eleccionInicial ? datosIniciales : undefined,
    staleTime: Infinity,
  });

  const handleSeleccionar = useCallback(
    (id: IdConvocatoria) => {
      if (id === eleccionActiva) return;
      const params = new URLSearchParams(searchParams.toString());
      params.set("eleccion", id);
      router.replace(`/historico?${params.toString()}`, { scroll: false });
    },
    [eleccionActiva, router, searchParams],
  );

  if (indice.convocatorias.length === 0) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Históricos</h1>
        <EstadoVacio titulo="No hay convocatorias históricas disponibles">
          Ejecuta el pipeline de históricos para cargar los datos de elecciones anteriores.
        </EstadoVacio>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Históricos</h1>
        <p className="text-sm text-ink-muted">
          Elecciones generales anteriores al Congreso
          {metaActiva ? ` · ${metaActiva.titulo}` : ""}.
        </p>
      </header>

      <SelectorConvocatoria
        convocatorias={indice.convocatorias}
        activa={eleccionActiva}
        onSeleccionar={handleSeleccionar}
      />

      {isPending && !data ? (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-5">
            <div className="min-w-0 lg:col-span-3">
              <Cargando etiqueta="Cargando resultados del Congreso…" alto="h-80" />
            </div>
            <div className="min-w-0 lg:col-span-2">
              <Cargando etiqueta="Cargando cifras de la convocatoria…" alto="h-80" />
            </div>
          </div>
          <Cargando etiqueta="Cargando mapa por provincias…" alto="h-80" />
          <Cargando etiqueta="Cargando evolución del escrutinio…" alto="h-56" />
        </div>
      ) : isError || !data ? (
        <EstadoError
          titulo="No se ha podido cargar la convocatoria seleccionada"
          onReintentar={() => {
            void refetch();
          }}
        >
          {error instanceof Error ? error.message : "Error inesperado al consultar los datos."}
        </EstadoError>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-5">
            <div className="min-w-0 lg:col-span-3">
              <HemicicloSlot
                convocatoria={data.convocatoria}
                anterior={data.anterior}
                linajes={linajes.partidos}
              />
            </div>
            <div className="min-w-0 lg:col-span-2">
              <DatosConvocatoria
                convocatoria={data.convocatoria}
                anterior={data.anterior}
                indice={indice.convocatorias}
                linajes={linajes.partidos}
              />
            </div>
          </div>

          <MapaHistoricoSlot
            convocatoria={data.convocatoria}
            anterior={data.anterior}
            indice={indice.convocatorias}
            linajes={linajes.partidos}
          />

          <EvolucionSlot convocatoria={data.convocatoria} linajes={linajes.partidos} />

          <p className="text-xs text-ink-muted">Fuente: {data.convocatoria.fuente}.</p>
        </>
      )}
    </section>
  );
}
