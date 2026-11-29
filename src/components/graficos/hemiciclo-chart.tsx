"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { ScatterChart } from "echarts/charts";
import { GraphicComponent, GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { useTema } from "@/components/theme/tema";
import { formatNumero, formatPorcentaje } from "@/lib/format";
import { asignarEscanos, posicionesHemiciclo } from "@/lib/historico/hemiciclo";

echarts.use([ScatterChart, TooltipComponent, GridComponent, GraphicComponent, SVGRenderer]);

/** Un grupo de escaños del hemiciclo, ya ordenado de izquierda a derecha por quien lo usa. */
export interface GrupoHemicicloGrafico {
  id: string;
  siglas: string;
  /** Color ya resuelto con colorPartido(). */
  color: string;
  escanos: number;
  /** % de voto válido, para el tooltip. */
  porcentaje?: number;
  /** Líneas extra del tooltip (texto plano). */
  detalle?: readonly string[];
}

export interface HemicicloChartProps {
  grupos: readonly GrupoHemicicloGrafico[];
  /** Total de escaños del hemiciclo (350). Los que no reparten los grupos salen «por asignar». */
  total?: number;
  mayoria?: number;
  /** Texto bajo el hemiciclo; por defecto «350 · mayoría 176». */
  etiqueta?: string;
  destacadoId?: string | null;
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

const POR_ASIGNAR = "__por-asignar__";

/**
 * Hemiciclo de escaños con Apache ECharts (renderer SVG, solo cliente, ADR 0002), compartido por
 * la portada (DS-04) e Históricos (HI-05). Coloca los escaños con `posicionesHemiciclo()`, en
 * el orden de `grupos`; los que falten hasta `total` se pintan «por asignar» en surface-2.
 */
export function HemicicloChart({
  grupos,
  total = 350,
  mayoria = Math.floor(total / 2) + 1,
  etiqueta,
  destacadoId = null,
  onSeleccionar,
}: HemicicloChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tema = useTema();
  const onSeleccionarRef = useRef(onSeleccionar);
  useEffect(() => {
    onSeleccionarRef.current = onSeleccionar;
  }, [onSeleccionar]);

  const asignados = grupos.reduce((s, g) => s + g.escanos, 0);
  const porAsignar = Math.max(0, total - asignados);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: "svg" });
    // Pocos escaños (los 48 de Cataluña en las porras): más filas y puntos más grandes, para
    // que no queden dos arcos sueltos.
    const pocos = total < 100;
    const posiciones = posicionesHemiciclo(total, pocos ? { filas: 4 } : {});

    function pintar() {
      if (!el) return;
      const w = el.clientWidth || 320;
      const surface = leerTokenCss("surface", tema === "oscuro" ? "#191919" : "#ffffff");
      const surface2 = leerTokenCss("surface-2", tema === "oscuro" ? "#242424" : "#f1f1f1");
      const ink = leerTokenCss("ink", tema === "oscuro" ? "#efefef" : "#191919");
      const inkMuted = leerTokenCss("ink-muted", tema === "oscuro" ? "#9c9c9c" : "#666666");
      const line = leerTokenCss("line", tema === "oscuro" ? "#303030" : "#e7e7e7");
      const fontSans = leerTokenCss("font-sans", "system-ui, sans-serif");

      const todos =
        porAsignar > 0
          ? [
              ...grupos.map((g) => ({ id: g.id, escanos: g.escanos })),
              { id: POR_ASIGNAR, escanos: porAsignar },
            ]
          : grupos.map((g) => ({ id: g.id, escanos: g.escanos }));
      const asignaciones = asignarEscanos(posiciones, todos);
      const symbolSize = pocos
        ? Math.max(8, Math.min(20, w * 0.04))
        : Math.max(5, Math.min(13, w * 0.022));
      const datosDe = (id: string) =>
        posiciones
          .map((p, idx) => (asignaciones[idx] === id ? [p.x, p.y] : null))
          .filter((c): c is [number, number] => c !== null);

      const series = grupos.map((g) => ({
        type: "scatter" as const,
        name: g.siglas,
        symbolSize,
        itemStyle: {
          color: g.color,
          borderColor: surface,
          borderWidth: 1,
          opacity: destacadoId !== null && destacadoId !== g.id ? 0.2 : 1,
        },
        emphasis: { scale: 1.25 },
        data: datosDe(g.id),
      }));
      if (porAsignar > 0) {
        series.push({
          type: "scatter" as const,
          name: "Por asignar",
          symbolSize,
          itemStyle: { color: surface2, borderColor: line, borderWidth: 1, opacity: 1 },
          emphasis: { scale: 1 },
          data: datosDe(POR_ASIGNAR),
        });
      }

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
                typeof params === "object" && params !== null && "seriesIndex" in params
                  ? Number((params as { seriesIndex?: number }).seriesIndex)
                  : -1;
              const g = grupos[idx];
              if (!g) return `${formatNumero(porAsignar)} escaños por asignar`;
              const lineas = [
                `<strong>${escaparHtml(g.siglas)}</strong> · ${formatNumero(g.escanos)} escaños`,
              ];
              if (g.porcentaje !== undefined) {
                lineas.push(
                  `<span style="color:${inkMuted}">${formatPorcentaje(g.porcentaje)} del voto válido</span>`,
                );
              }
              for (const d of g.detalle ?? [])
                lineas.push(`<span style="color:${inkMuted}">${escaparHtml(d)}</span>`);
              return lineas.join("<br/>");
            },
          },
          graphic: [
            {
              type: "line",
              silent: true,
              shape: { x1: w / 2, y1: 6, x2: w / 2, y2: Math.max(24, el.clientHeight - 28) },
              style: { stroke: inkMuted, lineWidth: 1, lineDash: [4, 4], opacity: 0.65 },
            },
            {
              type: "text",
              left: "center",
              bottom: 2,
              silent: true,
              style: {
                text: etiqueta ?? `${total} · mayoría ${mayoria}`,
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
  }, [grupos, destacadoId, tema, total, mayoria, etiqueta, porAsignar]);

  const ariaLabel = `Hemiciclo de ${total} escaños (mayoría ${mayoria}): ${grupos
    .map((g) => `${g.siglas} ${g.escanos}`)
    .join(", ")}${porAsignar > 0 ? `, ${porAsignar} por asignar` : ""}`;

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
