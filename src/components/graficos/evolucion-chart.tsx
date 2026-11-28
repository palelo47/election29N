"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { LabelLayout } from "echarts/features";
import { SVGRenderer } from "echarts/renderers";
import { useTema } from "@/components/theme/tema";
import { formatNumero, formatPorcentaje } from "@/lib/format";

echarts.use([
  LineChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  LabelLayout,
  SVGRenderer,
]);

/** Una línea de la gráfica: escaños de un partido (o «Resto») según avanza el escrutinio. */
export interface SerieEvolucionGrafico {
  id: string;
  siglas: string;
  /** Color ya resuelto con colorPartido(). */
  color: string;
  /** [% escrutado, escaños], de menos a más escrutado. */
  puntos: readonly (readonly [number, number])[];
}

export interface EvolucionChartProps {
  series: readonly SerieEvolucionGrafico[];
  total?: number;
  mayoria?: number;
}

function leerTokenCss(nombre: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(`--${nombre}`).trim();
  return val || fallback;
}

let lienzoMedida: CanvasRenderingContext2D | null = null;
function anchoTexto(texto: string, fuente: string): number {
  lienzoMedida ??= document.createElement("canvas").getContext("2d");
  if (!lienzoMedida) return texto.length * 7;
  lienzoMedida.font = fuente;
  return lienzoMedida.measureText(texto).width;
}

function escaparHtml(texto: string): string {
  return texto
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Escaños según el voto escrutado (HI-06): una línea por serie con ECharts (renderer SVG, solo
 * cliente, ADR 0002), línea de mayoría, etiqueta final con la sigla y tooltip por corte.
 */
export function EvolucionChart({
  series,
  total = 350,
  mayoria = Math.floor(total / 2) + 1,
}: EvolucionChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tema = useTema();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: "svg" });

    function pintar() {
      const surface = leerTokenCss("surface", tema === "oscuro" ? "#191919" : "#ffffff");
      const ink = leerTokenCss("ink", tema === "oscuro" ? "#efefef" : "#191919");
      const inkMuted = leerTokenCss("ink-muted", tema === "oscuro" ? "#9c9c9c" : "#666666");
      const line = leerTokenCss("line", tema === "oscuro" ? "#303030" : "#e7e7e7");
      const fontSans = leerTokenCss("font-sans", "system-ui, sans-serif");
      const maximo = Math.max(mayoria, ...series.flatMap((s) => s.puntos.map(([, y]) => y)));
      const texto = { color: inkMuted, fontFamily: fontSans, fontSize: 12 };
      const fuente = `12px ${fontSans}`;
      // Margen derecho a medida de la etiqueta final más larga, hasta un 30 % del ancho; si no
      // cabe (móvil), se acorta la sigla con «…» pero el número de escaños se ve siempre.
      const anchoMaximo = Math.max(48, (containerRef.current?.clientWidth || 320) * 0.3);
      const etiquetas = series.map((s) => {
        const valor = ` ${formatNumero(s.puntos.at(-1)?.[1] ?? 0)}`;
        let siglas = s.siglas;
        while (siglas.length > 1 && anchoTexto(siglas + valor, fuente) > anchoMaximo) {
          siglas = `${siglas.slice(0, -2).trimEnd()}…`;
        }
        return siglas + valor;
      });
      const anchoEtiqueta = Math.ceil(Math.max(24, ...etiquetas.map((e) => anchoTexto(e, fuente))));

      chart.setOption(
        {
          animation: false,
          grid: { left: 36, right: anchoEtiqueta + 12, top: 16, bottom: 28 },
          xAxis: {
            type: "value",
            min: 0,
            max: 100,
            interval: 25,
            axisLabel: { ...texto, formatter: (v: number) => `${formatNumero(v)} %` },
            axisLine: { lineStyle: { color: line } },
            axisTick: { show: false },
            splitLine: { show: false },
          },
          yAxis: {
            type: "value",
            min: 0,
            max: Math.ceil((maximo + 10) / 25) * 25,
            interval: 50,
            axisLabel: { ...texto, formatter: (v: number) => formatNumero(v) },
            splitLine: { lineStyle: { color: line } },
          },
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: surface,
            borderColor: line,
            borderWidth: 1,
            textStyle: { color: ink, fontFamily: fontSans, fontSize: 13 },
            axisPointer: { type: "line", lineStyle: { color: inkMuted, type: "dashed" } },
            formatter: (params: unknown) => {
              const lista = (Array.isArray(params) ? params : [params]) as {
                seriesIndex: number;
                value: [number, number];
              }[];
              const x = lista[0]?.value[0] ?? 0;
              const filas = lista
                .map((p) => ({ s: series[p.seriesIndex], y: p.value[1] }))
                .filter((f) => f.s)
                .sort((a, b) => b.y - a.y)
                .map(
                  (f) =>
                    `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px;background:${f.s!.color}"></span>${escaparHtml(f.s!.siglas)} <strong>${formatNumero(f.y)}</strong>`,
                );
              const asignados = lista.reduce((s, p) => s + p.value[1], 0);
              if (asignados < total)
                filas.push(
                  `<span style="color:${inkMuted}">${formatNumero(total - asignados)} por asignar</span>`,
                );
              return [
                `<span style="color:${inkMuted}">${formatPorcentaje(x)} escrutado</span>`,
                ...filas,
              ].join("<br/>");
            },
          },
          labelLayout: { moveOverlap: "shiftY" },
          series: series.map((s, i) => ({
            type: "line",
            name: s.siglas,
            data: s.puntos.map(([x, y]) => [x, y]),
            showSymbol: false,
            symbolSize: 6,
            lineStyle: { color: s.color, width: 2.5 },
            itemStyle: { color: s.color },
            emphasis: { focus: "series" },
            endLabel: {
              show: true,
              color: ink,
              fontFamily: fontSans,
              fontSize: 12,
              formatter: () => etiquetas[i] ?? s.siglas,
            },
            markLine:
              i === 0
                ? {
                    silent: true,
                    symbol: "none",
                    lineStyle: { color: inkMuted, type: "dashed", width: 1 },
                    label: {
                      position: "insideStartTop",
                      color: inkMuted,
                      fontFamily: fontSans,
                      fontSize: 12,
                      formatter: `Mayoría ${formatNumero(mayoria)}`,
                    },
                    data: [{ yAxis: mayoria }],
                  }
                : undefined,
          })),
        },
        true,
      );
    }

    pintar();
    const ro = new ResizeObserver(() => {
      chart.resize();
      pintar();
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.dispose();
    };
  }, [series, tema, total, mayoria]);

  const ultimo = (s: SerieEvolucionGrafico) => s.puntos[s.puntos.length - 1]?.[1] ?? 0;
  const ariaLabel = `Evolución de escaños según el voto escrutado, mayoría ${mayoria}. Al final: ${series
    .map((s) => `${s.siglas} ${ultimo(s)}`)
    .join(", ")}`;

  return (
    <div ref={containerRef} role="img" aria-label={ariaLabel} className="h-72 w-full sm:h-80" />
  );
}
