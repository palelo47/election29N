"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Boton, Cargando, EstadoError, EstadoVacio } from "@/components/ui";
import type { ClasificacionPorraAdmin } from "@/lib/porras/types";
import type { EstadoEnDirecto } from "@/lib/sources";
import {
  ConfirmarFinalizar,
  ResultadosFinalesVista,
  SeguirPorraVista,
} from "./clasificacion-vistas";

/** El admin nunca pregunta más a menudo que esto, aunque `config:pollMs` sea menor. */
const POLL_MINIMO_MS = 5_000;
const POLL_POR_DEFECTO_MS = 30_000;

class NoAutorizado extends Error {}
class NoEncontrada extends Error {}

async function leerClasificacion(
  id: string,
  cache?: RequestCache,
): Promise<ClasificacionPorraAdmin> {
  const res = await fetch(`/api/porras/admin/porras/${id}/clasificacion`, { cache });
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
}

const MENSAJE_FINALIZAR: Record<string, string> = {
  sin_datos: "Aún no hay datos de escrutinio: no se puede finalizar.",
  no_encontrada: "Esta porra ya no existe.",
};

/**
 * «Seguir porra» (PR-13) con «Finalizar porra» (PR-14): clasificación en directo que se
 * refresca con el polling de la app; una vez finalizada, la pantalla de resultados finales.
 */
export function SeguirPorra({ id, onVolver, onNoAutorizado }: SeguirPorraProps) {
  const q = useClasificacionPorra(id);
  const queryClient = useQueryClient();
  const [confirmando, setConfirmando] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const [errorFinalizar, setErrorFinalizar] = useState<string | null>(null);

  const noAutorizado = q.error instanceof NoAutorizado;
  useEffect(() => {
    if (noAutorizado) onNoAutorizado();
  }, [noAutorizado, onNoAutorizado]);

  async function finalizar() {
    setFinalizando(true);
    setErrorFinalizar(null);
    try {
      const res = await fetch(`/api/porras/admin/porras/${id}/finalizar`, { method: "POST" });
      if (res.status === 401) {
        onNoAutorizado();
        return;
      }
      // 409 ya_finalizada: otra pestaña se adelantó; se muestra la foto que ya existe.
      const body = (await res.json().catch(() => ({}))) as { error?: string; mensaje?: string };
      if (!res.ok && body.error !== "ya_finalizada") {
        setErrorFinalizar(
          MENSAJE_FINALIZAR[body.error ?? ""] ??
            body.mensaje ??
            "No se ha podido finalizar. Inténtalo de nuevo.",
        );
        return;
      }
      setConfirmando(false);
      // La clasificación se guarda 5 s en la caché HTTP del navegador (`max-age=5`): sin
      // saltársela, la pantalla seguiría en el directo (con «Finalizar porra») tras finalizar.
      const clave = ["porras", "admin", "clasificacion", id];
      try {
        queryClient.setQueryData(clave, await leerClasificacion(id, "no-store"));
      } catch {
        await queryClient.invalidateQueries({ queryKey: clave });
      }
    } catch {
      setErrorFinalizar("Error de conexión al finalizar. Inténtalo de nuevo.");
    } finally {
      setFinalizando(false);
    }
  }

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

  if (q.data.fuente === "final") {
    return <ResultadosFinalesVista datos={q.data} onVolver={onVolver} />;
  }

  return (
    <SeguirPorraVista
      datos={q.data}
      onVolver={onVolver}
      // Mientras se confirma, el único botón primario es «Sí, finalizar».
      onFinalizar={
        confirmando
          ? undefined
          : () => {
              setErrorFinalizar(null);
              setConfirmando(true);
            }
      }
      confirmacion={
        confirmando ? (
          <ConfirmarFinalizar
            porcEscrutado={q.data.resultado.porcEscrutado}
            enviando={finalizando}
            error={errorFinalizar}
            onConfirmar={() => void finalizar()}
            onCancelar={() => setConfirmando(false)}
          />
        ) : undefined
      }
      errorRefresco={
        q.isError ? "No se ha podido actualizar: se muestra el último dato bueno." : null
      }
    />
  );
}
