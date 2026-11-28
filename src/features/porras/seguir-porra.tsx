"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Boton, Cargando, EstadoError, EstadoVacio } from "@/components/ui";
import type { ClasificacionPorraAdmin } from "@/lib/porras/types";
import type { EstadoEnDirecto } from "@/lib/sources";
import { SeguirPorraVista } from "./clasificacion-vistas";

/** El admin nunca pregunta más a menudo que esto, aunque `config:pollMs` sea menor. */
const POLL_MINIMO_MS = 5_000;
const POLL_POR_DEFECTO_MS = 30_000;

class NoAutorizado extends Error {}
class NoEncontrada extends Error {}

async function leerClasificacion(id: string): Promise<ClasificacionPorraAdmin> {
  const res = await fetch(`/api/porras/admin/porras/${id}/clasificacion`);
  if (res.status === 401) throw new NoAutorizado();
  if (res.status === 404) throw new NoEncontrada();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as ClasificacionPorraAdmin;
}

async function leerEstado(): Promise<EstadoEnDirecto> {
  const res = await fetch("/api/live/estado");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as EstadoEnDirecto;
}

export function useClasificacionPorra(id: string) {
  const estado = useQuery({
    queryKey: ["live", "estado"],
    queryFn: leerEstado,
    refetchInterval: (q) => q.state.data?.pollMs ?? POLL_POR_DEFECTO_MS,
    refetchIntervalInBackground: false,
  });
  const pollMs = Math.max(POLL_MINIMO_MS, estado.data?.pollMs ?? POLL_POR_DEFECTO_MS);

  return useQuery({
    queryKey: ["porras", "admin", "clasificacion", id],
    queryFn: () => leerClasificacion(id),
    // Una porra finalizada ya no cambia: deja de preguntar.
    refetchInterval: (q) => (q.state.data?.fuente === "final" ? false : pollMs),
    refetchIntervalInBackground: false,
    retry: (n, err) => !(err instanceof NoAutorizado || err instanceof NoEncontrada) && n < 2,
  });
}

export interface SeguirPorraProps {
  id: string;
  onVolver: () => void;
  /** La sesión caducó: vuelve a la pantalla de acceso. */
  onNoAutorizado: () => void;
  /** Lo añade PR-14 (finalizar). */
  onFinalizar?: () => void;
  confirmacion?: React.ReactNode;
}

/** «Seguir porra» (PR-13): clasificación en directo que se refresca con el polling de la app. */
export function SeguirPorra({
  id,
  onVolver,
  onNoAutorizado,
  onFinalizar,
  confirmacion,
}: SeguirPorraProps) {
  const q = useClasificacionPorra(id);

  const noAutorizado = q.error instanceof NoAutorizado;
  useEffect(() => {
    if (noAutorizado) onNoAutorizado();
  }, [noAutorizado, onNoAutorizado]);

  if (q.isPending) {
    return <Cargando etiqueta="Calculando la clasificación…" alto="h-64" />;
  }

  if (!q.data) {
    const noExiste = q.error instanceof NoEncontrada;
    return (
      <section className="space-y-4">
        <Boton variante="fantasma" tamano="sm" onClick={onVolver}>
          ← Porras
        </Boton>
        {noExiste ? (
          <EstadoVacio titulo="Esta porra ya no existe" />
        ) : (
          <EstadoError
            titulo="No se ha podido calcular la clasificación"
            onReintentar={() => void q.refetch()}
          />
        )}
      </section>
    );
  }

  return (
    <SeguirPorraVista
      datos={q.data}
      onVolver={onVolver}
      onFinalizar={onFinalizar}
      confirmacion={confirmacion}
      errorRefresco={
        q.isError ? "No se ha podido actualizar: se muestra el último dato bueno." : null
      }
    />
  );
}
