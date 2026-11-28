"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useTema } from "@/components/theme/tema";
import { Boton, Cargando, Insignia, Tarjeta } from "@/components/ui";
import { formatNumero } from "@/lib/format";
import type { LinajePartido, ResultadoConvocatoria } from "@/lib/historico/types";
import {
  construirGruposComoHoy,
  construirGruposEntonces,
  resumenReagrupacionTexto,
  type VistaHemiciclo,
} from "./hemiciclo-utils";
import { TablaPartidos } from "./tabla-partidos";

const HemicicloChart = dynamic(
  () => import("./hemiciclo-chart").then((mod) => mod.HemicicloChart),
  {
    ssr: false,
    loading: () => <Cargando etiqueta="Cargando hemiciclo del Congreso…" alto="h-52 sm:h-64" />,
  },
);

export interface HemicicloSlotProps {
  convocatoria: ResultadoConvocatoria;
  anterior: ResultadoConvocatoria | null;
  linajes: Readonly<Record<string, LinajePartido>>;
}

/**
 * Tarjeta «Escaños en el Congreso» (HI-05, diseño HI-01):
 * - Hemiciclo ECharts de 350 escaños en 8 filas con línea de mayoría 176.
 * - Conmutador «Como en YYYY» vs «Agrupado como hoy» (rebrandings y alianzas hacia 2026).
 * - Leyenda interactiva (sigla + escaños) sincronizada con el hemiciclo y con «Ver tabla».
 */
export function HemicicloSlot({ convocatoria, anterior, linajes }: HemicicloSlotProps) {
  const tema = useTema();
  const [vista, setVista] = useState<VistaHemiciclo>("entonces");
  const [mostrarTabla, setMostrarTabla] = useState(false);
  const [destacadoId, setDestacadoId] = useState<string | null>(null);

  const anio = convocatoria.fecha.slice(0, 4);

  const grupos = useMemo(
    () =>
      vista === "entonces"
        ? construirGruposEntonces(convocatoria, linajes, tema)
        : construirGruposComoHoy(convocatoria, linajes, tema),
    [convocatoria, linajes, tema, vista],
  );

  // Si la selección previa ya no existe tras cambiar de convocatoria o vista, la ignoramos.
  const grupoDestacado = useMemo(
    () => (destacadoId ? (grupos.find((g) => g.id === destacadoId) ?? null) : null),
    [grupos, destacadoId],
  );
  const destacadoActivoId = grupoDestacado?.id ?? null;

  const explicacionHoy = useMemo(
    () => resumenReagrupacionTexto(convocatoria, linajes),
    [convocatoria, linajes],
  );

  const handleCambioVista = (nuevaVista: VistaHemiciclo) => {
    setVista(nuevaVista);
    setDestacadoId(null);
  };

  return (
    <Tarjeta
      titulo="Escaños en el Congreso"
      className="h-full"
      extra={
        <Boton tamano="sm" variante="fantasma" onClick={() => setMostrarTabla((prev) => !prev)}>
          {mostrarTabla ? "Ver hemiciclo" : "Ver tabla"}
        </Boton>
      }
    >
      <div className="space-y-3">
        <div
          role="group"
          aria-label="Modo de agrupación del hemiciclo"
          className="inline-flex flex-wrap gap-1 rounded-lg border border-line p-1"
        >
          <button
            type="button"
            aria-pressed={vista === "entonces"}
            onClick={() => handleCambioVista("entonces")}
            className={`min-h-[36px] rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              vista === "entonces"
                ? "bg-ink text-plane"
                : "text-ink-muted hover:bg-surface-2 hover:text-ink"
            }`}
          >
            Como en {anio}
          </button>
          <button
            type="button"
            aria-pressed={vista === "hoy"}
            onClick={() => handleCambioVista("hoy")}
            className={`min-h-[36px] rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              vista === "hoy"
                ? "bg-ink text-plane"
                : "text-ink-muted hover:bg-surface-2 hover:text-ink"
            }`}
          >
            Agrupado como hoy
          </button>
        </div>

        {mostrarTabla ? (
          <TablaPartidos
            convocatoria={convocatoria}
            anterior={anterior}
            linajes={linajes}
            destacadoId={vista === "entonces" ? destacadoActivoId : null}
          />
        ) : (
          <>
            <HemicicloChart
              grupos={grupos}
              destacadoId={destacadoActivoId}
              onSeleccionar={setDestacadoId}
            />

            <ul
              aria-label="Escaños por partido"
              className="flex flex-wrap gap-x-2 gap-y-1.5 text-sm"
            >
              {grupos.map((g) => {
                const activo = destacadoActivoId === g.id;
                const atenuado = destacadoActivoId !== null && !activo;
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      aria-pressed={activo}
                      onClick={() => setDestacadoId(activo ? null : g.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                        activo ? "bg-surface-2 ring-1 ring-ink" : "hover:bg-surface-2"
                      } ${atenuado ? "opacity-55" : ""}`}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-block size-2.5 shrink-0 rounded-sm ring-1 ring-line"
                        style={{ backgroundColor: g.color }}
                      />
                      <span className="font-medium text-ink">{g.siglas}</span>
                      <span className="text-ink-muted tabular-nums">{formatNumero(g.escanos)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {grupoDestacado && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">
                      {grupoDestacado.siglas} ({formatNumero(grupoDestacado.escanos)} escaños)
                    </span>
                    <Insignia>{grupoDestacado.etiquetaHoy}</Insignia>
                  </div>
                  {grupoDestacado.detalleRelacion && (
                    <p className="text-xs text-ink-muted">{grupoDestacado.detalleRelacion}</p>
                  )}
                </div>
                <Boton tamano="sm" variante="fantasma" onClick={() => setDestacadoId(null)}>
                  Quitar filtro
                </Boton>
              </div>
            )}
          </>
        )}

        {vista === "hoy" && <p className="text-sm text-ink-muted">{explicacionHoy}</p>}
      </div>
    </Tarjeta>
  );
}
