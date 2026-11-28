"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { ScatterChart } from "echarts/charts";
import { GraphicComponent, GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { useTema } from "@/components/theme/tema";
import { formatNumero, formatPorcentaje } from "@/lib/format";
import { asignarEscanos, posicionesHemiciclo } from "@/lib/historico/hemiciclo";
import { MAYORIA_ABSOLUTA } from "@/lib/historico/types";
import type { GrupoHemiciclo } from "./hemiciclo-utils";

echarts.use([ScatterChart, TooltipComponent, GridComponent, GraphicComponent, SVGRenderer]);

interface HemicicloChartProps {
  grupos: readonly GrupoHemiciclo[];
  destacadoId: string | null;
  onSeleccionar?: (id: string | null) => void;
}

function leerTokenCss(nombre: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(`--${nombre}`).trim();
  return val || fallback;
}

function escaparHtml(texto: string): string {
  return texto
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Hemiciclo interactivo de 350 escaños con Apache ECharts (renderer SVG, solo cliente, ADR 0002).
 * Coloca los escaños en 8 arcos concéntricos con `posicionesHemiciclo(350)` y línea de mayoría 176.
 */
export function HemicicloChart({ grupos, destacadoId, onSeleccionar }: HemicicloChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tema = useTema();
  const onSeleccionarRef = useRef(onSeleccionar);
  useEffect(() => {
    onSeleccionarRef.current = onSeleccionar;
  }, [onSeleccionar]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: "svg" });
    const posiciones = posicionesHemiciclo(350);

    function pintar() {
      if (!el) return;
      const w = el.clientWidth || 320;
      const surface = leerTokenCss("surface", tema === "oscuro" ? "#191919" : "#ffffff");
      const ink = leerTokenCss("ink", tema === "oscuro" ? "#f5f5f5" : "#0b0b0b");
      const inkMuted = leerTokenCss("ink-muted", tema === "oscuro" ? "#a3a3a3" : "#5c5c5c");
      const line = leerTokenCss("line", tema === "oscuro" ? "#2e2e2e" : "#e5e5e5");
      const fontSans = leerTokenCss("font-sans", "system-ui, sans-serif");

      const asignaciones = asignarEscanos(
        posiciones,
        grupos.map((g) => ({ id: g.id, escanos: g.escanos })),
      );

      const symbolSize = Math.max(5, Math.min(13, w * 0.022));

      const series = grupos.map((g) => {
        const atenuado = destacadoId !== null && destacadoId !== g.id;
        return {
          type: "scatter" as const,
          name: g.siglas,
          symbolSize,
          itemStyle: {
            color: g.color,
            borderColor: surface,
            borderWidth: 1,
            opacity: atenuado ? 0.2 : 1,
          },
          emphasis: {
            scale: 1.25,
          },
          data: posiciones
            .map((p, idx) => (asignaciones[idx] === g.id ? [p.x, p.y] : null))
            .filter((coord): coord is [number, number] => coord !== null),
        };
      });

      chart.setOption(
        {
          animation: false,
          grid: { left: 4, right: 4, top: 8, bottom: 20 },
          xAxis: { min: -1.04, max: 1.04, show: false },
          yAxis: { min: -0.04, max: 1.06, show: false },
          tooltip: {
            trigger: "item",
            confine: true,
            backgroundColor: surface,
            borderColor: line,
            borderWidth: 1,
            textStyle: { color: ink, fontFamily: fontSans, fontSize: 13 },
            formatter: (params: unknown) => {
              const idx =
                typeof params === "object" &&
                params !== null &&
                "seriesIndex" in params &&
                typeof (params as { seriesIndex?: number }).seriesIndex === "number"
                  ? (params as { seriesIndex: number }).seriesIndex
                  : -1;
              const g = grupos[idx];
              if (!g) return "";
              const lineas = [
                `<strong>${escaparHtml(g.siglas)}</strong> · ${formatNumero(g.escanos)} escaños`,
              ];
              if (g.porcentaje !== undefined) {
                lineas.push(
                  `<span style="color:${inkMuted}">${formatPorcentaje(g.porcentaje)} del voto válido</span>`,
                );
              }
              if (g.constituyentes.length > 1) {
                const detalle = g.constituyentes
                  .map((c) => `${c.siglas} (${formatNumero(c.escanos)})`)
                  .join(" + ");
                lineas.push(`<span style="color:${inkMuted}">${escaparHtml(detalle)}</span>`);
              } else if (g.tipoRelacion !== "continuidad") {
                lineas.push(`<span style="color:${inkMuted}">${escaparHtml(g.etiquetaHoy)}</span>`);
              }
              return lineas.join("<br/>");
            },
          },
          graphic: [
            {
              type: "line",
              silent: true,
              shape: {
                x1: w / 2,
                y1: 6,
                x2: w / 2,
                y2: Math.max(24, el.clientHeight - 28),
              },
              style: {
                stroke: inkMuted,
                lineWidth: 1,
                lineDash: [4, 4],
                opacity: 0.65,
              },
            },
            {
              type: "text",
              left: "center",
              bottom: 2,
              silent: true,
              style: {
                text: `350 · mayoría ${MAYORIA_ABSOLUTA}`,
                fill: inkMuted,
                font: `12px ${fontSans}`,
              },
            },
          ],
          series,
        },
        true,
      );
    }

    pintar();

    chart.on("click", (params: { seriesIndex?: number }) => {
      if (typeof params.seriesIndex !== "number") return;
      const g = grupos[params.seriesIndex];
      if (!g || !onSeleccionarRef.current) return;
      onSeleccionarRef.current(destacadoId === g.id ? null : g.id);
    });

    const ro = new ResizeObserver(() => {
      chart.resize();
      pintar();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.dispose();
    };
  }, [grupos, destacadoId, tema]);

  const ariaLabel = `Hemiciclo de 350 escaños (mayoría ${MAYORIA_ABSOLUTA}): ${grupos
    .map((g) => `${g.siglas} ${g.escanos}`)
    .join(", ")}`;

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      className="w-full"
      style={{ aspectRatio: "2 / 1.08" }}
    />
  );
}
