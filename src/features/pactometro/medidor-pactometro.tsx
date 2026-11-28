"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ECharts } from "echarts/core";
import { useTema } from "@/components/theme/tema";
import { ESCANOS_CONGRESO, mayoriaAbsoluta } from "@/lib/electoral/mayorias";
import { formatNumero } from "@/lib/format";
import type { PartidoPactometro, ResultadoPactometro, SeleccionPactometro } from "@/lib/pactometro";
import type { Tema } from "@/lib/partidos/colores";
import {
  construirPorcionesMedidor,
  TOKENS_PACTOMETRO_DEFECTO,
  type PorcionMedidor,
  type TokensPactometro,
} from "./pactometro-utils";

type EChartsCoreModule = typeof import("echarts/core");

let echartsPactometroPromise: Promise<EChartsCoreModule> | null = null;

async function cargarEChartsPactometro(): Promise<EChartsCoreModule> {
  if (echartsPactometroPromise) return echartsPactometroPromise;

  echartsPactometroPromise = (async () => {
    const [echarts, { PieChart }, { GraphicComponent, TooltipComponent }, { SVGRenderer }] =
      await Promise.all([
        import("echarts/core"),
        import("echarts/charts"),
        import("echarts/components"),
        import("echarts/renderers"),
      ]);

    echarts.use([PieChart, TooltipComponent, GraphicComponent, SVGRenderer]);
    return echarts;
  })().catch((err) => {
    echartsPactometroPromise = null;
    throw err;
  });

  return echartsPactometroPromise;
}

function leerTokensCss(tema: Tema): TokensPactometro {
  if (typeof window === "undefined") return TOKENS_PACTOMETRO_DEFECTO[tema];
  const style = getComputedStyle(document.documentElement);
  const leer = (nombre: string, fallback: string) =>
    style.getPropertyValue(nombre).trim() || fallback;
  const def = TOKENS_PACTOMETRO_DEFECTO[tema];
  return {
    surface: leer("--surface", def.surface),
    surface2: leer("--surface-2", def.surface2),
    ink: leer("--ink", def.ink),
    inkMuted: leer("--ink-muted", def.inkMuted),
    line: leer("--line", def.line),
  };
}

function prefiereMovimientoReducido(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function escaparHtml(texto: string): string {
  return texto
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function construirOpcionMedidor(
  el: HTMLDivElement,
  porciones: readonly PorcionMedidor[],
  tokens: TokensPactometro,
  mayoria: number,
  sinAnimacion: boolean,
) {
  const w = Math.max(240, el.clientWidth || 340);
  const h = Math.max(150, el.clientHeight || 220);
  const cx = w / 2;
  const cy = h * 0.94;
  const rExt = Math.max(48, Math.min(w / 2 - 6, cy - 30));
  const rInt = rExt * 0.62;

  return {
    animation: !sinAnimacion,
    animationDuration: sinAnimacion ? 0 : 350,
    animationDurationUpdate: sinAnimacion ? 0 : 400,
    tooltip: {
      trigger: "item" as const,
      confine: true,
      backgroundColor: tokens.surface,
      borderColor: tokens.line,
      borderWidth: 1,
      textStyle: { color: tokens.ink, fontSize: 13 },
      formatter: (params: { data?: { name?: string; value?: number; bloque?: string } }) => {
        const d = params.data;
        if (!d || d.bloque === "resto" || !d.name) return "";
        const bloque = d.bloque === "si" ? "Sí" : "No";
        const n = d.value ?? 0;
        return `<strong>${escaparHtml(d.name)}</strong> · ${formatNumero(n)} ${n === 1 ? "escaño" : "escaños"} (${bloque})`;
      },
    },
    series: [
      {
        type: "pie" as const,
        startAngle: 180,
        endAngle: 0,
        clockwise: true,
        center: [cx, cy],
        radius: [rInt, rExt],
        padAngle: 0,
        label: { show: false },
        labelLine: { show: false },
        emphasis: { scale: false },
        itemStyle: {
          borderColor: tokens.surface,
          borderWidth: 2,
        },
        data: porciones.map((p) => ({
          name: p.name,
          value: p.value,
          bloque: p.bloque,
          tooltip: p.bloque === "resto" ? { show: false } : undefined,
          itemStyle: {
            color: p.color,
            opacity: p.opacity,
          },
        })),
      },
    ],
    graphic: [
      {
        type: "line" as const,
        silent: true,
        shape: { x1: cx, y1: cy - rExt - 8, x2: cx, y2: cy - rInt + 6 },
        style: { stroke: tokens.ink, lineWidth: 2 },
      },
      {
        type: "text" as const,
        silent: true,
        left: "center",
        top: Math.max(2, cy - rExt - 26),
        style: {
          text: String(mayoria),
          fill: tokens.ink,
          font: "700 13px ui-sans-serif, system-ui, -apple-system, sans-serif",
        },
      },
    ],
  };
}

export interface MedidorPactometroProps {
  partidos: readonly PartidoPactometro[];
  seleccion: SeleccionPactometro;
  resultado: ResultadoPactometro;
  pantallaGrande?: boolean;
  totalEscanos?: number;
}

/**
 * Medidor semicircular del pactómetro en ECharts (SVG, ADR 0002):
 * Sí desde la izquierda, No desde la derecha al 55 % de opacidad y marca de 176 en el centro.
 */
export function MedidorPactometro({
  partidos,
  seleccion,
  resultado,
  pantallaGrande = false,
  totalEscanos = ESCANOS_CONGRESO,
}: MedidorPactometroProps) {
  const tema = useTema();
  const mayoria = mayoriaAbsoluta(totalEscanos);
  const [listo, setListo] = useState(false);
  const [tamanoTick, setTamanoTick] = useState(0);

  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);

  const tokens = useMemo(() => leerTokensCss(tema), [tema]);
  const porciones = useMemo(
    () => construirPorcionesMedidor(partidos, seleccion, resultado, tema, tokens, totalEscanos),
    [partidos, seleccion, resultado, tema, tokens, totalEscanos],
  );

  useEffect(() => {
    let activo = true;
    let ro: ResizeObserver | null = null;

    async function montar() {
      const echarts = await cargarEChartsPactometro();
      if (!activo || !contenedorRef.current) return;

      const chart = echarts.init(contenedorRef.current, undefined, { renderer: "svg" });
      chartRef.current = chart;

      ro = new ResizeObserver(() => {
        chart.resize();
        setTamanoTick((n) => n + 1);
      });
      ro.observe(contenedorRef.current);

      setListo(true);
    }

    void montar();

    return () => {
      activo = false;
      ro?.disconnect();
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    const el = contenedorRef.current;
    if (!listo || !chart || !el) return;

    const tokensActuales = leerTokensCss(tema);
    const opcion = construirOpcionMedidor(
      el,
      porciones,
      tokensActuales,
      mayoria,
      prefiereMovimientoReducido(),
    );
    chart.setOption(opcion, { notMerge: true });
  }, [listo, porciones, tema, mayoria, tamanoTick]);

  const etiquetaAccesible = `Medidor semicircular del pactómetro: ${formatNumero(resultado.si)} síes, ${formatNumero(resultado.no)} noes, ${formatNumero(resultado.abstencion)} abstenciones y ${formatNumero(resultado.sinDecidir)} sin decidir de ${formatNumero(totalEscanos)} escaños. Mayoría absoluta en ${formatNumero(mayoria)}.`;

  return (
    <div
      className={`relative mx-auto w-full ${pantallaGrande ? "max-w-4xl" : "max-w-xl"}`}
      role="img"
      aria-label={etiquetaAccesible}
    >
      <div
        ref={contenedorRef}
        className={`w-full ${pantallaGrande ? "h-64 sm:h-80 md:h-96" : "h-52 sm:h-64"}`}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-2 flex flex-col items-center text-center tabular-nums"
      >
        <span
          className={`font-bold leading-none tracking-tight text-ink ${
            pantallaGrande ? "text-6xl sm:text-7xl" : "text-4xl sm:text-5xl"
          }`}
        >
          {formatNumero(resultado.si)}
        </span>
        <span
          className={`mt-1 text-ink-muted ${
            pantallaGrande ? "text-base sm:text-lg" : "text-xs sm:text-sm"
          }`}
        >
          síes · {formatNumero(resultado.no)} noes · {formatNumero(resultado.abstencion)} abst.
        </span>
      </div>
    </div>
  );
}
