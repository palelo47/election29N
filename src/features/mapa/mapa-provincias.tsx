"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ECharts } from "echarts/core";
import type { FeatureCollection } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import { useTema } from "@/components/theme/tema";
import { Boton, Cargando, EstadoError, Tarjeta } from "@/components/ui";
import { ESCALA_OPACIDAD } from "@/lib/dashboard/types";
import { formatNombreAmbito, formatPorcentaje } from "@/lib/format";
import type { Tema } from "@/lib/partidos/colores";
import type { MetaPartido, ResumenCircunscripcion } from "@/lib/sources/types";
import {
  construirDatosMapaProvincias,
  formatearTooltipProvincia,
  ordenarProvinciasTabla,
  resolverColorAgrupacion,
  resolverSiglaAgrupacion,
  TOKENS_MAPA_DEFECTO,
  type DatoMapaProvincia,
  type TokensMapa,
} from "./mapa-utils";

const MAP_NAME = "espana-provincias-29n";
const MAP_TOPOJSON_URL = "/maps/espana-provincias.topojson";

type EChartsCoreModule = typeof import("echarts/core");

let mapaRegistradoPromise: Promise<EChartsCoreModule> | null = null;

async function cargarEChartsYMapa(): Promise<EChartsCoreModule> {
  if (mapaRegistradoPromise) return mapaRegistradoPromise;

  mapaRegistradoPromise = (async () => {
    const [echarts, { MapChart }, { TooltipComponent }, { SVGRenderer }, topojsonClient, resp] =
      await Promise.all([
        import("echarts/core"),
        import("echarts/charts"),
        import("echarts/components"),
        import("echarts/renderers"),
        import("topojson-client"),
        fetch(MAP_TOPOJSON_URL),
      ]);

    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} al cargar el mapa de provincias`);
    }

    const topo = (await resp.json()) as Topology<{
      collection: GeometryCollection<{ name?: string }>;
    }>;

    const geo = topojsonClient.feature(topo, topo.objects.collection) as FeatureCollection;
    // Quitamos el recuadro auxiliar de Canarias ("line") para que no sea seleccionable
    geo.features = geo.features.filter((f) => f.properties?.name !== "line");

    echarts.use([MapChart, TooltipComponent, SVGRenderer]);
    echarts.registerMap(MAP_NAME, geo as Parameters<typeof echarts.registerMap>[1]);
    return echarts;
  })().catch((err) => {
    mapaRegistradoPromise = null;
    throw err;
  });

  return mapaRegistradoPromise;
}

function leerTokensCss(tema: Tema): TokensMapa {
  if (typeof window === "undefined") return TOKENS_MAPA_DEFECTO[tema];
  const style = getComputedStyle(document.documentElement);
  const leer = (nombre: string, fallback: string) =>
    style.getPropertyValue(nombre).trim() || fallback;
  const def = TOKENS_MAPA_DEFECTO[tema];
  return {
    surface: leer("--surface", def.surface),
    surface2: leer("--surface-2", def.surface2),
    ink: leer("--ink", def.ink),
    inkMuted: leer("--ink-muted", def.inkMuted),
    line: leer("--line", def.line),
  };
}

export interface MapaProvinciasProps {
  circunscripciones: readonly ResumenCircunscripcion[];
  partidos: Readonly<Record<string, MetaPartido>>;
  /** Callback al pulsar una provincia en el mapa o en la tabla (lo consume DS-06, /mapa e /historico). */
  onSeleccionarProvincia?: (provincia: ResumenCircunscripcion) => void;
  /** scopeId o código INE de la provincia seleccionada actualmente. */
  provinciaSeleccionadaId?: string | null;
  /** Permite abrir en vista tabla o mapa. Por defecto "mapa". */
  vistaInicial?: "mapa" | "tabla";
  /** Título de la tarjeta. Por defecto "Provincias". */
  titulo?: string;
  /** Etiquetas accesibles opcionales para el botón Ver tabla / Ver mapa (útil con varias tablas en la página). */
  ariaLabelVerTabla?: string;
  ariaLabelVerMapa?: string;
  /** Dato de la última columna de la tabla: "escrutado" (directo, por defecto) o "participacion" (históricos). */
  columnaFinalTabla?: "escrutado" | "participacion";
  /** Si se muestra la muestra "Sin datos" en la leyenda de opacidad. Por defecto true. */
  mostrarSinDatosEnLeyenda?: boolean;
  /** Texto del pie explicativo. */
  pie?: string;
}

function LeyendaOpacidad({ mostrarSinDatos = true }: { mostrarSinDatos?: boolean }) {
  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-muted"
      aria-label="Leyenda de opacidad del mapa"
    >
      <span>% de voto del que más escaños tiene:</span>
      {ESCALA_OPACIDAD.map((tramo) => (
        <span key={tramo.etiqueta} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-5 rounded-sm bg-ink ring-1 ring-line"
            style={{ opacity: tramo.opacidad }}
          />
          {tramo.etiqueta}
        </span>
      ))}
      {mostrarSinDatos && (
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-5 rounded-sm bg-surface-2 ring-1 ring-line"
          />
          Sin datos
        </span>
      )}
    </div>
  );
}

function TablaProvincias({
  circunscripciones,
  partidos,
  tema,
  provinciaSeleccionadaId,
  onSeleccionarProvincia,
  columnaFinal = "escrutado",
}: {
  circunscripciones: readonly ResumenCircunscripcion[];
  partidos: Readonly<Record<string, MetaPartido>>;
  tema: Tema;
  provinciaSeleccionadaId?: string | null;
  onSeleccionarProvincia?: (provincia: ResumenCircunscripcion) => void;
  columnaFinal?: "escrutado" | "participacion";
}) {
  const filas = useMemo(() => ordenarProvinciasTabla(circunscripciones), [circunscripciones]);
  const interactiva = Boolean(onSeleccionarProvincia);

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="border-b border-line text-xs text-ink-muted">
            <th scope="col" className="py-2 pr-3 text-left font-medium">
              Provincia
            </th>
            <th scope="col" className="py-2 pr-3 text-left font-medium">
              Lidera
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">
              Escaños
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              {columnaFinal === "participacion" ? "Participación" : "Escrutado"}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {filas.map((p) => {
            const seleccionada =
              Boolean(provinciaSeleccionadaId) &&
              (p.ambitoId === provinciaSeleccionadaId || p.codigo === provinciaSeleccionadaId);
            const lider = p.porcEscrutado > 0 ? p.lider : null;

            return (
              <tr
                key={p.ambitoId}
                tabIndex={interactiva ? 0 : undefined}
                aria-selected={interactiva ? seleccionada : undefined}
                onClick={interactiva ? () => onSeleccionarProvincia?.(p) : undefined}
                onKeyDown={
                  interactiva
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSeleccionarProvincia?.(p);
                        }
                      }
                    : undefined
                }
                className={`${interactiva ? "cursor-pointer hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none" : ""} ${
                  seleccionada ? "bg-surface-2" : ""
                }`}
              >
                <td className="py-2 pr-3 font-medium">{formatNombreAmbito(p.nombre)}</td>
                <td className="py-2 pr-3">
                  {lider ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-line"
                        style={{
                          backgroundColor: resolverColorAgrupacion(
                            lider.agrupacion,
                            partidos,
                            tema,
                          ),
                        }}
                      />
                      <span>
                        {resolverSiglaAgrupacion(lider.agrupacion, partidos)} ·{" "}
                        {formatPorcentaje(lider.porcentaje)}
                      </span>
                    </span>
                  ) : (
                    <span className="text-ink-muted">Sin datos</span>
                  )}
                </td>
                <td className="py-2 pr-3 text-right">
                  {lider ? lider.escanos : 0}/{p.escanosEnJuego}
                </td>
                <td className="py-2 text-right text-ink-muted">
                  {formatPorcentaje(
                    columnaFinal === "participacion" ? p.participacion : p.porcEscrutado,
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Mapa coroplético de las 52 circunscripciones de España con alternativa accesible en tabla
 * (DS-01 / DS-05 / HI-07, ADR 0003). Reutilizable en portada (`/`), `/mapa` e `/historico`.
 */
export function MapaProvincias({
  circunscripciones,
  partidos,
  onSeleccionarProvincia,
  provinciaSeleccionadaId = null,
  vistaInicial = "mapa",
  titulo = "Provincias",
  ariaLabelVerTabla,
  ariaLabelVerMapa,
  columnaFinalTabla = "escrutado",
  mostrarSinDatosEnLeyenda = true,
  pie = "Color: partido con más escaños en la provincia (si empatan, el más votado). Pulsa una provincia para ver su detalle. Fuente: Ministerio del Interior.",
}: MapaProvinciasProps) {
  const tema = useTema();
  const [vista, setVista] = useState<"mapa" | "tabla">(vistaInicial);
  const [estadoMapa, setEstadoMapa] = useState<"cargando" | "listo" | "error">("cargando");
  const [reintento, setReintento] = useState(0);

  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);
  const onSeleccionarRef = useRef(onSeleccionarProvincia);

  useEffect(() => {
    onSeleccionarRef.current = onSeleccionarProvincia;
  }, [onSeleccionarProvincia]);

  const datosMapa = useMemo(() => {
    const tokens = leerTokensCss(tema);
    return construirDatosMapaProvincias(
      circunscripciones,
      partidos,
      tema,
      tokens,
      provinciaSeleccionadaId,
    );
  }, [circunscripciones, partidos, tema, provinciaSeleccionadaId]);

  const datosRef = useRef({ datosMapa, partidos, tema });
  useEffect(() => {
    datosRef.current = { datosMapa, partidos, tema };
  }, [datosMapa, partidos, tema]);

  // Inicialización diferida de ECharts + TopoJSON solo cuando la vista mapa está activa
  useEffect(() => {
    if (vista !== "mapa") return;
    let activo = true;
    let ro: ResizeObserver | null = null;

    async function montar() {
      try {
        const echarts = await cargarEChartsYMapa();
        if (!activo || !contenedorRef.current) return;

        const chart = echarts.init(contenedorRef.current, undefined, { renderer: "svg" });
        chartRef.current = chart;

        chart.on("click", (params) => {
          const item = params.data as DatoMapaProvincia | undefined;
          if (item?.provincia) {
            onSeleccionarRef.current?.(item.provincia);
          }
        });

        ro = new ResizeObserver(() => {
          if (!activo || chart.isDisposed() || !contenedorRef.current?.clientWidth) return;
          chart.resize();
        });
        ro.observe(contenedorRef.current);

        setEstadoMapa("listo");
      } catch {
        if (!activo) return;
        setEstadoMapa("error");
      }
    }

    void montar();

    return () => {
      activo = false;
      ro?.disconnect();
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, [vista, reintento]);

  // Actualiza colores, tooltip y datos cuando cambia el escrutinio o el tema
  useEffect(() => {
    const chart = chartRef.current;
    if (vista !== "mapa" || estadoMapa !== "listo" || !chart) return;

    const tokens = leerTokensCss(tema);
    chart.setOption({
      animation: false,
      tooltip: {
        trigger: "item",
        confine: true,
        backgroundColor: tokens.surface,
        borderColor: tokens.line,
        borderWidth: 1,
        textStyle: { color: tokens.ink, fontSize: 13 },
        formatter: (params: { data?: DatoMapaProvincia }) => {
          const prov = params.data?.provincia;
          if (!prov) return "";
          return formatearTooltipProvincia(prov, partidos);
        },
      },
      series: [
        {
          type: "map",
          map: MAP_NAME,
          roam: false,
          selectedMode: false,
          aspectScale: 0.8,
          layoutCenter: ["50%", "50%"],
          layoutSize: "104%",
          itemStyle: {
            borderColor: tokens.surface,
            borderWidth: 0.6,
          },
          emphasis: {
            label: { show: false },
            itemStyle: {
              borderColor: tokens.ink,
              borderWidth: 1.5,
              areaColor: undefined,
            },
          },
          data: datosMapa,
        },
      ],
    });
  }, [vista, estadoMapa, datosMapa, partidos, tema]);

  return (
    <Tarjeta
      titulo={titulo}
      extra={
        <Boton
          tamano="sm"
          variante="fantasma"
          aria-label={vista === "mapa" ? ariaLabelVerTabla : ariaLabelVerMapa}
          aria-pressed={vista === "tabla"}
          onClick={() => {
            setVista((prev) => {
              const siguiente = prev === "mapa" ? "tabla" : "mapa";
              if (siguiente === "mapa") setEstadoMapa("cargando");
              return siguiente;
            });
          }}
        >
          {vista === "mapa" ? "Ver tabla" : "Ver mapa"}
        </Boton>
      }
    >
      <div className="space-y-3">
        {vista === "tabla" ? (
          <TablaProvincias
            circunscripciones={circunscripciones}
            partidos={partidos}
            tema={tema}
            provinciaSeleccionadaId={provinciaSeleccionadaId}
            onSeleccionarProvincia={onSeleccionarProvincia}
            columnaFinal={columnaFinalTabla}
          />
        ) : (
          <>
            {estadoMapa === "error" ? (
              <EstadoError
                titulo="No se ha podido cargar el mapa"
                onReintentar={() => {
                  setEstadoMapa("cargando");
                  setReintento((n) => n + 1);
                }}
              >
                Puedes consultar los resultados provincia a provincia con «Ver tabla».
              </EstadoError>
            ) : (
              <div className="relative mx-auto w-full max-w-3xl">
                {estadoMapa === "cargando" && (
                  <div className="absolute inset-0 z-10 flex items-center">
                    <Cargando etiqueta="Cargando mapa de España por provincias…" alto="h-full" />
                  </div>
                )}
                <div
                  ref={contenedorRef}
                  role="img"
                  aria-label="Mapa de España por provincias coloreado por el partido con más escaños. Hay una tabla con los mismos datos."
                  className="w-full touch-pan-y"
                  style={{ aspectRatio: "1.45 / 1" }}
                />
              </div>
            )}
            <LeyendaOpacidad mostrarSinDatos={mostrarSinDatosEnLeyenda} />
          </>
        )}
        <p className="text-xs text-ink-muted">{pie}</p>
      </div>
    </Tarjeta>
  );
}
