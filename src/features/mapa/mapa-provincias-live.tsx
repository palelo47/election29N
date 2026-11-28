"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cargando, EstadoError } from "@/components/ui";
import type {
  EstadoEnDirecto,
  ResumenCircunscripcion,
  ResumenEnDirecto,
} from "@/lib/sources/types";
import { MapaProvincias } from "./mapa-provincias";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

interface MapaProvinciasLiveProps {
  /** Callback opcional cuando un contenedor (como DS-06) controla la selección de provincia. */
  onSeleccionarProvincia?: (provincia: ResumenCircunscripcion) => void;
  provinciaSeleccionadaId?: string | null;
}

/**
 * Conecta `MapaProvincias` con el polling compartido de `/api/live/estado` y `/api/live/resumen`
 * (reutiliza las mismas claves de TanStack Query que la cabecera para evitar peticiones extra).
 */
export function MapaProvinciasLive({
  onSeleccionarProvincia,
  provinciaSeleccionadaId,
}: MapaProvinciasLiveProps) {
  const [seleccionLocal, setSeleccionLocal] = useState<string | null>(null);

  const estadoQuery = useQuery<EstadoEnDirecto>({
    queryKey: ["live", "estado"],
    queryFn: () => fetchJson<EstadoEnDirecto>("/api/live/estado"),
    refetchInterval: (query) => query.state.data?.pollMs ?? 30_000,
    refetchIntervalInBackground: false,
  });

  const pollMs = estadoQuery.data?.pollMs ?? 30_000;
  const shouldPollResumen =
    estadoQuery.data?.modo === "simulacion" || Boolean(estadoQuery.data?.abierto);

  const resumenQuery = useQuery<ResumenEnDirecto>({
    queryKey: ["live", "resumen", "congreso"],
    queryFn: () => fetchJson<ResumenEnDirecto>("/api/live/resumen?e=congreso"),
    enabled: shouldPollResumen,
    refetchInterval: pollMs,
    refetchIntervalInBackground: false,
  });

  if (
    estadoQuery.isLoading ||
    (shouldPollResumen && resumenQuery.isLoading && !resumenQuery.data)
  ) {
    return <Cargando etiqueta="Cargando mapa de provincias…" alto="h-80" />;
  }

  if (estadoQuery.isError || (shouldPollResumen && resumenQuery.isError && !resumenQuery.data)) {
    return (
      <EstadoError
        titulo="No se ha podido cargar el mapa de provincias"
        onReintentar={() => {
          void estadoQuery.refetch();
          if (shouldPollResumen) void resumenQuery.refetch();
        }}
      >
        Se vuelve a intentar automáticamente.
      </EstadoError>
    );
  }

  const circunscripciones = resumenQuery.data?.circunscripciones ?? [];
  const partidos = resumenQuery.data?.partidos ?? {};

  return (
    <MapaProvincias
      circunscripciones={circunscripciones}
      partidos={partidos}
      provinciaSeleccionadaId={provinciaSeleccionadaId ?? seleccionLocal}
      onSeleccionarProvincia={(prov) => {
        setSeleccionLocal(prov.ambitoId);
        onSeleccionarProvincia?.(prov);
      }}
    />
  );
}
