"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTema } from "@/components/theme/tema";
import {
  Boton,
  Cargando,
  EstadoError,
  EstadoVacio,
  Insignia,
  Tarjeta,
  UltimaActualizacion,
} from "@/components/ui";
import { ESCANOS_CONGRESO, mayoriaAbsoluta } from "@/lib/electoral/mayorias";
import { formatNumero, formatPorcentaje } from "@/lib/format";
import {
  alternarVoto,
  aplicarPactoPredefinido,
  estadoASearchParams,
  estadoDesdeSearchParams,
  evaluarPactometro,
  identificarPactoActivo,
  PACTOS_PREDEFINIDOS,
  PARTIDOS_2023_OFICIAL,
  partidosDesdeResumen,
  reconciliarPartidosDirecto,
  reiniciarSeleccion,
  type OrigenEscanos,
  type PartidoPactometro,
  type SeleccionPactometro,
  type VotoPactometro,
} from "@/lib/pactometro";
import { colorPartido, type Tema } from "@/lib/partidos/colores";
import type { EstadoEnDirecto, ResumenEnDirecto } from "@/lib/sources/types";
import { MedidorPactometro } from "./medidor-pactometro";
import {
  agruparPartidosPorVoto,
  construirTituloPantallaGrande,
  describirDesenlace,
} from "./pactometro-utils";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

const OPCIONES_VOTO: readonly {
  voto: VotoPactometro;
  etiquetaCorta: string;
  etiquetaCompleta: string;
}[] = [
  { voto: "si", etiquetaCorta: "Sí", etiquetaCompleta: "Sí" },
  { voto: "abstencion", etiquetaCorta: "Abst.", etiquetaCompleta: "Abstención" },
  { voto: "no", etiquetaCorta: "No", etiquetaCompleta: "No" },
];

function ColumnaResumenBloque({
  titulo,
  total,
  partidos,
  tema,
  vacioTexto,
  atenuado = false,
}: {
  titulo: string;
  total: number;
  partidos: readonly PartidoPactometro[];
  tema: Tema;
  vacioTexto: string;
  atenuado?: boolean;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2 border-b border-line pb-2">
        <h3 className="text-base font-semibold tracking-tight">{titulo}</h3>
        <span className="text-lg font-bold tabular-nums">{formatNumero(total)}</span>
      </div>
      {partidos.length === 0 ? (
        <p className="text-sm text-ink-muted">{vacioTexto}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {partidos.map((p) => (
            <li
              key={p.clave}
              className={`inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-sm tabular-nums ${
                atenuado ? "opacity-80" : ""
              }`}
            >
              <span
                aria-hidden="true"
                className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-line"
                style={{ backgroundColor: colorPartido(p.clave, p.color, tema) }}
              />
              <span className="font-semibold">{p.siglas}</span>
              <span className="text-ink-muted">{formatNumero(p.escanos)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Página interactiva `/pactometro` (PM-03):
 * medidor semicircular ECharts, fichas de partido Sí/Abst./No, pactos rápidos,
 * selector directo/2023 con aviso provisional, URL compartible y modo pantalla grande.
 */
export function PactometroClient() {
  const searchParams = useSearchParams();
  const tema = useTema();

  const estadoInicial = useMemo(
    () => estadoDesdeSearchParams(searchParams.toString()),
    // Solo se lee al hidratar/montar la página desde la URL inicial.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [origen, setOrigen] = useState<OrigenEscanos>(estadoInicial.origen);
  const [seleccion, setSeleccion] = useState<SeleccionPactometro>(estadoInicial.seleccion);
  const [pantallaGrande, setPantallaGrande] = useState<boolean>(estadoInicial.pantallaGrande);
  const [enlaceCopiado, setEnlaceCopiado] = useState(false);

  // Polling compartido con la cabecera y el mapa (reutiliza caché de TanStack Query)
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

  // Sincroniza la URL compartible sin provocar recargas ni saltos de scroll
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = estadoASearchParams({ origen, seleccion, pantallaGrande });
    const nextSearch = params.toString();
    const currentSearch = window.location.search.replace(/^\?/, "");
    if (nextSearch !== currentSearch) {
      const nextUrl = nextSearch
        ? `${window.location.pathname}?${nextSearch}`
        : window.location.pathname;
      window.history.replaceState(null, "", nextUrl);
    }
  }, [origen, seleccion, pantallaGrande]);

  // Permite salir de pantalla grande con Escape
  useEffect(() => {
    if (!pantallaGrande) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPantallaGrande(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pantallaGrande]);

  const partidosBaseDirecto = useMemo(
    () => (resumenQuery.data ? partidosDesdeResumen(resumenQuery.data, "directo") : []),
    [resumenQuery.data],
  );

  const partidosBase2023 = useMemo(() => {
    if (resumenQuery.data?.anterior) {
      const desdeResumen = partidosDesdeResumen(resumenQuery.data, "resultado-2023");
      if (desdeResumen.length > 0) return desdeResumen;
    }
    return PARTIDOS_2023_OFICIAL;
  }, [resumenQuery.data]);

  const partidos = useMemo(() => {
    const base = origen === "resultado-2023" ? partidosBase2023 : partidosBaseDirecto;
    return reconciliarPartidosDirecto(base, seleccion, PARTIDOS_2023_OFICIAL);
  }, [origen, partidosBase2023, partidosBaseDirecto, seleccion]);

  const resultado = useMemo(
    () => evaluarPactometro(partidos, seleccion, ESCANOS_CONGRESO),
    [partidos, seleccion],
  );
  const desenlace = useMemo(() => describirDesenlace(resultado, ESCANOS_CONGRESO), [resultado]);
  const pactoActivo = useMemo(
    () => identificarPactoActivo(partidos, seleccion, PACTOS_PREDEFINIDOS),
    [partidos, seleccion],
  );
  const agrupados = useMemo(
    () => agruparPartidosPorVoto(partidos, seleccion),
    [partidos, seleccion],
  );
  const tituloPantalla = useMemo(
    () => construirTituloPantallaGrande(pactoActivo, partidos, seleccion),
    [pactoActivo, partidos, seleccion],
  );

  const porcEscrutado = resumenQuery.data?.nacional.porcEscrutado ?? 0;
  const esSimulacion = estadoQuery.data?.modo === "simulacion";
  const actualizadoEn =
    resumenQuery.data?.nacional.actualizadoEn ?? estadoQuery.data?.actualizadoEn ?? null;
  const desactualizado = Boolean(resumenQuery.data?.stale || estadoQuery.data?.stale);
  const haySeleccion = Object.keys(seleccion).length > 0;
  const mayoria = mayoriaAbsoluta(ESCANOS_CONGRESO);

  const cargandoDirecto =
    origen === "directo" &&
    (estadoQuery.isLoading || (shouldPollResumen && resumenQuery.isLoading && !resumenQuery.data));

  const errorDirecto =
    origen === "directo" &&
    (estadoQuery.isError || (shouldPollResumen && resumenQuery.isError && !resumenQuery.data));

  const sinDatosDirecto =
    origen === "directo" && !cargandoDirecto && !errorDirecto && partidosBaseDirecto.length === 0;

  async function copiarEnlace() {
    if (typeof window === "undefined") return;
    const params = estadoASearchParams({ origen, seleccion, pantallaGrande });
    const qs = params.toString();
    const url = `${window.location.origin}${window.location.pathname}${qs ? `?${qs}` : ""}`;
    try {
      await navigator.clipboard.writeText(url);
      setEnlaceCopiado(true);
      window.setTimeout(() => setEnlaceCopiado(false), 2500);
    } catch {
      // Sin acceso al portapapeles en contextos restringidos: la URL ya está actualizada en la barra.
      setEnlaceCopiado(false);
    }
  }

  const insigniaOrigen =
    origen === "resultado-2023" ? (
      <Insignia tono="neutro">Resultado oficial · 2023</Insignia>
    ) : (
      <div className="flex flex-wrap items-center gap-2">
        <Insignia tono="aviso">Provisional · {formatPorcentaje(porcEscrutado)} escrutado</Insignia>
        {esSimulacion && <Insignia tono="neutro">Simulación · 2023</Insignia>}
      </div>
    );

  if (pantallaGrande) {
    return (
      <div
        role="region"
        aria-label="Pactómetro en pantalla grande"
        className="fixed inset-0 z-40 flex flex-col justify-between gap-6 overflow-y-auto bg-plane px-4 py-5 sm:px-8 sm:py-8"
      >
        <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold tracking-tight sm:text-3xl">{tituloPantalla}</h1>
            <div className="flex flex-wrap items-center gap-2">
              {insigniaOrigen}
              {origen === "directo" && (
                <span className="text-xs text-ink-muted">
                  Los escaños pueden cambiar hasta el final del escrutinio.
                </span>
              )}
            </div>
          </div>
          <Boton variante="secundario" onClick={() => setPantallaGrande(false)}>
            Salir de pantalla grande
          </Boton>
        </header>

        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-5">
          <MedidorPactometro
            partidos={partidos}
            seleccion={seleccion}
            resultado={resultado}
            pantallaGrande
          />
          <div role="status" aria-live="polite" className="max-w-2xl space-y-1.5 text-center">
            <div className="flex justify-center">
              <Insignia tono={desenlace.tono}>{desenlace.insignia}</Insignia>
            </div>
            <p className="text-xl font-semibold tracking-tight sm:text-2xl">{desenlace.titular}</p>
            <p className="text-sm text-ink-muted sm:text-base">{desenlace.detalle}</p>
          </div>
        </div>

        <div className="mx-auto grid w-full max-w-6xl gap-4 md:grid-cols-2">
          <ColumnaResumenBloque
            titulo="Sí"
            total={resultado.si}
            partidos={agrupados.si}
            tema={tema}
            vacioTexto="Ningún partido en Sí."
          />
          <ColumnaResumenBloque
            titulo="No"
            total={resultado.no}
            partidos={agrupados.no}
            tema={tema}
            vacioTexto="Ningún partido en No."
            atenuado
          />
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight">Pactómetro</h1>
          <p className="text-sm text-ink-muted">
            Simulador de mayorías de investidura en el Congreso ({formatNumero(ESCANOS_CONGRESO)}{" "}
            escaños · mayoría absoluta {formatNumero(mayoria)}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label="Origen de los escaños"
            className="inline-flex rounded-md border border-line bg-surface p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={origen === "directo"}
              onClick={() => setOrigen("directo")}
              className={`min-h-11 rounded px-3 text-sm font-medium transition-colors sm:min-h-9 ${
                origen === "directo"
                  ? "bg-ink text-plane"
                  : "text-ink-muted hover:bg-surface-2 hover:text-ink"
              }`}
            >
              Directo
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={origen === "resultado-2023"}
              onClick={() => setOrigen("resultado-2023")}
              className={`min-h-11 rounded px-3 text-sm font-medium transition-colors sm:min-h-9 ${
                origen === "resultado-2023"
                  ? "bg-ink text-plane"
                  : "text-ink-muted hover:bg-surface-2 hover:text-ink"
              }`}
            >
              Resultado 2023
            </button>
          </div>

          <Boton variante="secundario" onClick={() => void copiarEnlace()}>
            {enlaceCopiado ? "Enlace copiado" : "Copiar enlace"}
          </Boton>
          <Boton variante="secundario" onClick={() => setPantallaGrande(true)}>
            Pantalla grande
          </Boton>
        </div>
      </header>

      {cargandoDirecto ? (
        <Cargando etiqueta="Cargando escaños en directo para el pactómetro…" alto="h-80" />
      ) : errorDirecto ? (
        <EstadoError
          titulo="No se han podido cargar los escaños en directo"
          onReintentar={() => {
            void estadoQuery.refetch();
            if (shouldPollResumen) void resumenQuery.refetch();
          }}
        >
          <p>
            Se volverá a intentar automáticamente, o puedes simular pactos ahora con el resultado
            oficial de 2023.
          </p>
          <div className="mt-3">
            <Boton tamano="sm" onClick={() => setOrigen("resultado-2023")}>
              Usar resultado de 2023
            </Boton>
          </div>
        </EstadoError>
      ) : sinDatosDirecto ? (
        <EstadoVacio titulo="Todavía no hay escaños en directo">
          <p>
            El escrutinio en directo comenzará al cierre de los colegios. Mientras tanto puedes
            probar el pactómetro con el reparto definitivo de 2023.
          </p>
          <div className="mt-4 flex justify-center">
            <Boton variante="primario" onClick={() => setOrigen("resultado-2023")}>
              Probar con el resultado de 2023
            </Boton>
          </div>
        </EstadoVacio>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:items-start">
          {/* Izquierda: medidor, desenlace y pactos rápidos */}
          <div className="space-y-6">
            <Tarjeta
              extra={
                origen === "directo" && actualizadoEn ? (
                  <UltimaActualizacion fecha={actualizadoEn} desactualizado={desactualizado} />
                ) : (
                  <span className="tabular-nums">{formatNumero(ESCANOS_CONGRESO)} escaños</span>
                )
              }
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {insigniaOrigen}
                  {origen === "directo" && (
                    <p className="text-xs text-ink-muted">
                      Los escaños pueden cambiar hasta el final del escrutinio.
                    </p>
                  )}
                </div>

                <MedidorPactometro
                  partidos={partidos}
                  seleccion={seleccion}
                  resultado={resultado}
                />

                {/* Panel de resultado accesible */}
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-lg border border-line bg-surface-2/60 p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Insignia tono={desenlace.tono}>{desenlace.insignia}</Insignia>
                    <p className="text-base font-semibold tracking-tight">{desenlace.titular}</p>
                  </div>
                  <p className="mt-1.5 text-sm text-ink-muted">{desenlace.detalle}</p>
                  <span className="sr-only">{desenlace.textoAccesible}</span>

                  <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 text-sm tabular-nums sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-ink-muted">Sí</dt>
                      <dd className="font-semibold">{formatNumero(resultado.si)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink-muted">No</dt>
                      <dd className="font-semibold">{formatNumero(resultado.no)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink-muted">Abstención</dt>
                      <dd className="font-semibold">{formatNumero(resultado.abstencion)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink-muted">Sin decidir</dt>
                      <dd className="font-semibold">{formatNumero(resultado.sinDecidir)}</dd>
                    </div>
                  </dl>
                </div>

                {/* Pactos rápidos + Reiniciar */}
                <div className="space-y-2 border-t border-line pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-ink">Pactos rápidos</h2>
                    <Boton
                      tamano="sm"
                      variante="fantasma"
                      disabled={!haySeleccion}
                      onClick={() => setSeleccion(reiniciarSeleccion())}
                    >
                      Reiniciar
                    </Boton>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {PACTOS_PREDEFINIDOS.map((pacto) => {
                      const activo = pactoActivo?.id === pacto.id;
                      return (
                        <button
                          key={pacto.id}
                          type="button"
                          aria-pressed={activo}
                          title={pacto.descripcion}
                          onClick={() => setSeleccion(aplicarPactoPredefinido(pacto, partidos))}
                          className={`min-h-11 rounded-md border px-3 py-1.5 text-left text-sm font-medium transition-colors sm:min-h-9 ${
                            activo
                              ? "border-ink bg-ink text-plane"
                              : "border-line bg-surface text-ink hover:bg-surface-2"
                          }`}
                        >
                          {pacto.nombre}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </Tarjeta>
          </div>

          {/* Derecha: lista de partidos con botones táctiles Sí / Abst. / No */}
          <Tarjeta titulo="Partidos" extra="Pulsa de nuevo para quitar">
            <ul className="divide-y divide-line">
              {partidos.map((partido) => {
                const votoActual = seleccion[partido.clave];
                const color = colorPartido(partido.clave, partido.color, tema);
                return (
                  <li
                    key={partido.clave}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="inline-block size-3 shrink-0 rounded-full ring-1 ring-line"
                        style={{
                          backgroundColor: color,
                          opacity: votoActual === "no" ? 0.55 : 1,
                        }}
                      />
                      <span className="truncate text-sm font-semibold">{partido.siglas}</span>
                      <span className="text-sm tabular-nums text-ink-muted">
                        {formatNumero(partido.escanos)}
                      </span>
                    </div>

                    <div
                      role="group"
                      aria-label={`Voto de ${partido.siglas} (${formatNumero(partido.escanos)} ${partido.escanos === 1 ? "escaño" : "escaños"})`}
                      className="inline-flex shrink-0 items-center gap-1"
                    >
                      {OPCIONES_VOTO.map(({ voto, etiquetaCorta, etiquetaCompleta }) => {
                        const activo = votoActual === voto;
                        return (
                          <button
                            key={voto}
                            type="button"
                            aria-pressed={activo}
                            aria-label={`${partido.siglas}: ${etiquetaCompleta}`}
                            onClick={() =>
                              setSeleccion((prev) => alternarVoto(prev, partido.clave, voto))
                            }
                            className={`min-h-11 min-w-11 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-9 sm:min-w-10 ${
                              activo
                                ? "border-ink bg-ink text-plane"
                                : "border-line bg-surface text-ink-muted hover:bg-surface-2 hover:text-ink"
                            }`}
                          >
                            {etiquetaCorta}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Tarjeta>
        </div>
      )}
    </section>
  );
}
