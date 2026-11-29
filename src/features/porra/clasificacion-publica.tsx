"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Cargando, EstadoError, EstadoVacio } from "@/components/ui";
import { formatNumero } from "@/lib/format";
import type { ClasificacionPublica } from "@/lib/porras/clasificacion-publica";
import { TIPOS_PORRA } from "@/lib/porras/types";
import type { EstadoEnDirecto } from "@/lib/sources";
import { ResultadosFinalesVista, SeguirPorraVista } from "@/features/porras/clasificacion-vistas";
import { formatCierrePorra } from "./form-utils";

/** La CDN guarda la respuesta 15 s: preguntar más a menudo no trae datos nuevos. */
const POLL_MINIMO_MS = 15_000;
const POLL_POR_DEFECTO_MS = 30_000;

class NoEncontrada extends Error {}

async function leerClasificacion(id: string): Promise<ClasificacionPublica> {
  const res = await fetch(`/api/porras/${encodeURIComponent(id)}/clasificacion`);
  if (res.status === 404) throw new NoEncontrada();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as ClasificacionPublica;
}

async function leerEstado(): Promise<EstadoEnDirecto> {
  const res = await fetch("/api/live/estado");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as EstadoEnDirecto;
}

const enlace =
  "inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-medium";

/**
 * `/porras/[id]/clasificacion`: la clasificación que ven los participantes. Antes del cierre
 * solo dice cuándo se publicará; después, la misma vista que el admin (sin notas), que se
 * refresca sola con el escrutinio, y al finalizar el podio y la clasificación final.
 */
export function ClasificacionPublicaPorra({ porraId }: { porraId: string }) {
  const estado = useQuery({
    queryKey: ["live", "estado"],
    queryFn: leerEstado,
    refetchInterval: (q) => q.state.data?.pollMs ?? POLL_POR_DEFECTO_MS,
    refetchIntervalInBackground: false,
  });
  const pollMs = Math.max(POLL_MINIMO_MS, estado.data?.pollMs ?? POLL_POR_DEFECTO_MS);

  const q = useQuery({
    queryKey: ["porras", "publica", "clasificacion", porraId],
    queryFn: () => leerClasificacion(porraId),
    refetchInterval: (query) => {
      const d = query.state.data;
      return d?.estado === "visible" && d.datos.fuente === "final" ? false : pollMs;
    },
    refetchIntervalInBackground: false,
    retry: (n, err) => !(err instanceof NoEncontrada) && n < 2,
  });

  if (q.isPending) {
    return <Cargando etiqueta="Cargando la clasificación…" alto="h-64" />;
  }

  if (!q.data) {
    return (
      <div className="mx-auto max-w-lg py-6">
        {q.error instanceof NoEncontrada ? (
          <EstadoVacio titulo="Esta porra no existe">
            Comprueba que el enlace esté completo o pide a quien la organiza que te lo vuelva a
            enviar.
          </EstadoVacio>
        ) : (
          <EstadoError
            titulo="No se ha podido cargar la clasificación"
            onReintentar={() => void q.refetch()}
          />
        )}
      </div>
    );
  }

  const publica = q.data;

  if (publica.estado === "abierta") {
    return (
      <div className="mx-auto max-w-lg space-y-4 py-6">
        <header className="space-y-1">
          <p className="text-sm text-ink-muted">Porra · {TIPOS_PORRA[publica.porra.tipo].nombre}</p>
          <h1 className="text-2xl font-bold tracking-tight break-words">{publica.porra.nombre}</h1>
          <p className="text-sm text-ink-muted tabular-nums">
            {formatNumero(publica.participantes)}{" "}
            {publica.participantes === 1 ? "participante" : "participantes"}
          </p>
        </header>
        <EstadoVacio titulo="La clasificación se publica al cerrar la porra">
          Hasta las {formatCierrePorra(publica.porra.cierre)} las apuestas no se enseñan, para que
          nadie copie las de los demás. Después, esta página se actualiza sola con el escrutinio.
        </EstadoVacio>
        <Link href={`/porras/${porraId}`} className={`${enlace} w-full bg-ink text-plane`}>
          Participar en la porra
        </Link>
      </div>
    );
  }

  const { datos } = publica;
  return datos.fuente === "final" ? (
    <ResultadosFinalesVista datos={datos} />
  ) : (
    <SeguirPorraVista
      datos={datos}
      errorRefresco={
        q.isError ? "No se ha podido actualizar: se muestra el último dato bueno." : null
      }
    />
  );
}
