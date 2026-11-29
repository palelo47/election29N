"use client";

/**
 * Vistas del scoring de porras en el admin (diseño PR-08; las conectan PR-13 y PR-14).
 * Son presentacionales: reciben `ClasificacionPorraAdmin` y callbacks, sin fetch. El sistema de
 * diseño en Claude las pinta con datos de ejemplo (scripts/design-system/content/components).
 */

import { useMemo } from "react";
import { HemicicloChart, type GrupoHemicicloGrafico } from "@/components/graficos/hemiciclo-chart";
import { useTema } from "@/components/theme/tema";
import {
  Boton,
  Cifra,
  EstadoError,
  EstadoVacio,
  Insignia,
  Leyenda,
  Tarjeta,
  UltimaActualizacion,
} from "@/components/ui";
import { formatHora, formatNumero, formatPorcentaje } from "@/lib/format";
import { colorPartido } from "@/lib/partidos/colores";
import { BLOQUE_DERECHA, type FilaClasificacion } from "@/lib/porras/scoring";
import { TIPOS_PORRA, type ClasificacionPorraAdmin, type TipoPorra } from "@/lib/porras/types";

// ----------------------------------------------------------------------------- formato

const decimal1 = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** «65,8» */
export function formatPuntos(puntos: number): string {
  return decimal1.format(puntos);
}

function formatErrorBloque(f: FilaClasificacion): string {
  return f.errorBloque === null
    ? `${formatNumero(f.errorBloqueEscanos)} esc.`
    : formatPorcentaje(f.errorBloque * 100);
}

function siglasDerecha(tipo: TipoPorra): string {
  const def = TIPOS_PORRA[tipo];
  return BLOQUE_DERECHA[tipo].map((id) => def.opciones.find((o) => o.id === id)!.siglas).join("+");
}

function puestoTexto(puesto: number): string {
  return `${puesto}.º`;
}

// ----------------------------------------------------------------------------- piezas

function CabeceraPorra({
  datos,
  onVolver,
  accion,
}: {
  datos: ClasificacionPorraAdmin;
  onVolver?: () => void;
  accion?: React.ReactNode;
}) {
  const def = TIPOS_PORRA[datos.porra.tipo];
  const final = datos.fuente === "final";
  const simulado = datos.resultado.modo === "simulacion";
  return (
    <div className="space-y-3">
      {onVolver && (
        <Boton variante="fantasma" tamano="sm" onClick={onVolver}>
          ← Porras
        </Boton>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight break-words">{datos.porra.nombre}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Insignia tono="neutro">
              {def.nombre} · {formatNumero(def.escanosTotales)}
            </Insignia>
            {final ? (
              <Insignia tono="bien">Finalizada</Insignia>
            ) : (
              <Insignia tono="aviso">En directo</Insignia>
            )}
            {simulado && <Insignia tono="aviso">Resultados simulados</Insignia>}
            <span className="text-sm text-ink-muted tabular-nums">
              {formatNumero(datos.participantes)}{" "}
              {datos.participantes === 1 ? "participante" : "participantes"}
            </span>
          </div>
        </div>
        {accion && <div className="shrink-0">{accion}</div>}
      </div>
    </div>
  );
}

/** Lista de la clasificación: puesto, nombre, puntos y los dos errores; desplegable por fila. */
export function ListaClasificacion({
  tipo,
  filas,
}: {
  tipo: TipoPorra;
  filas: readonly FilaClasificacion[];
}) {
  const tema = useTema();
  const def = TIPOS_PORRA[tipo];
  const derecha = siglasDerecha(tipo);
  if (filas.length === 0) {
    return (
      <EstadoVacio titulo="Nadie ha participado">
        La clasificación aparece cuando haya participaciones.
      </EstadoVacio>
    );
  }
  return (
    <ol className="divide-y divide-line" aria-label="Clasificación">
      {filas.map((f) => (
        <li key={f.participacionId} className="py-1 first:pt-0 last:pb-0">
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-md py-2 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
              <span className="w-9 shrink-0 text-right text-sm font-semibold tabular-nums text-ink-muted">
                {puestoTexto(f.puesto)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{f.nombre}</span>
                <span className="block text-xs text-ink-muted tabular-nums">
                  Bloque {formatErrorBloque(f)} · Partidos {decimal1.format(f.errorPartidos)} esc.
                </span>
              </span>
              <span className="shrink-0 text-right tabular-nums">
                <span className="text-lg font-bold">{formatPuntos(f.puntos)}</span>
                <span className="ml-1 text-xs text-ink-muted">pts</span>
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-4 shrink-0 text-ink-muted transition-transform group-open:rotate-180"
                fill="currentColor"
              >
                <path d="M7 10l5 5 5-5H7z" />
              </svg>
            </summary>
            <div className="space-y-2 pb-3 pl-3 text-sm sm:pl-12">
              {f.nota && <p className="text-ink-muted">«{f.nota}»</p>}
              <ul className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 xl:grid-cols-3">
                {def.opciones.map((o) => {
                  const d = f.porOpcion[o.id]!;
                  return (
                    <li key={o.id} className="flex items-center gap-1.5 tabular-nums">
                      <span
                        aria-hidden="true"
                        className="inline-block size-2.5 shrink-0 rounded-sm ring-1 ring-line"
                        style={{ backgroundColor: colorPartido(o.id, o.colorOficial, tema) }}
                      />
                      <span className="min-w-0 truncate">{o.siglas}</span>
                      <span className="ml-auto font-medium">{formatNumero(d.predicho)}</span>
                      <span className="w-10 text-right text-xs text-ink-muted">
                        {d.diferencia === 0
                          ? "="
                          : `${d.diferencia > 0 ? "+" : "−"}${formatNumero(Math.abs(d.diferencia))}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-ink-muted tabular-nums">
                {derecha}: {formatNumero(f.derechaPredicha)} predichos · error total{" "}
                {decimal1.format(f.errorTotal * 100)} sobre 100
              </p>
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}

/**
 * Orden de las opciones en el hemiciclo, de izquierda a derecha (como en la portada): el
 * bloque de la derecha queda junto, a la derecha de la línea central.
 */
const ORDEN_HEMICICLO: Record<TipoPorra, readonly string[]> = {
  espana: ["fa", "psoe", "regionalistas", "pp", "vox"],
  catalunya: ["comuns", "erc", "psc", "otros", "junts", "pp", "vox"],
};

/** Escaños reales por opción en un hemiciclo, con su leyenda y el bloque de la derecha. */
export function ResultadoReal({
  tipo,
  porOpcion,
  titulo,
  extra,
}: {
  tipo: TipoPorra;
  porOpcion: Record<string, number>;
  titulo: string;
  extra?: React.ReactNode;
}) {
  const tema = useTema();
  const def = TIPOS_PORRA[tipo];
  const derecha = BLOQUE_DERECHA[tipo].reduce((s, id) => s + (porOpcion[id] ?? 0), 0);
  const grupos = useMemo<GrupoHemicicloGrafico[]>(
    () =>
      ORDEN_HEMICICLO[tipo].flatMap((id) => {
        const o = def.opciones.find((op) => op.id === id);
        if (!o) return [];
        return [
          {
            id: o.id,
            siglas: o.siglas,
            color: colorPartido(o.id, o.colorOficial, tema),
            escanos: porOpcion[o.id] ?? 0,
          },
        ];
      }),
    [def, porOpcion, tema, tipo],
  );
  return (
    <Tarjeta titulo={titulo} extra={extra}>
      <div className="mb-3">
        <HemicicloChart
          grupos={grupos}
          total={def.escanosTotales}
          etiqueta={
            tipo === "espana"
              ? undefined
              : `${formatNumero(def.escanosTotales)} escaños de Cataluña en el Congreso`
          }
        />
      </div>
      <Leyenda
        titulo="Escaños reales por opción"
        elementos={def.opciones.map((o) => ({
          id: o.id,
          etiqueta: o.siglas,
          color: colorPartido(o.id, o.colorOficial, tema),
          valor: formatNumero(porOpcion[o.id] ?? 0),
        }))}
      />
      <p className="mt-3 border-t border-line pt-3 text-sm text-ink-muted tabular-nums">
        Bloque de la derecha ({siglasDerecha(tipo)}):{" "}
        <span className="font-semibold text-ink">{formatNumero(derecha)}</span> de{" "}
        {formatNumero(def.escanosTotales)}
      </p>
    </Tarjeta>
  );
}

function ComoSePuntua({ tipo }: { tipo: TipoPorra }) {
  return (
    <p className="text-xs text-ink-muted">
      Puntos = 100 − error. El error pesa al 50 % el bloque de la derecha ({siglasDerecha(tipo)}) y
      el error por partido (media cuadrática), cada uno comparado con el peor de la porra.
    </p>
  );
}

// ----------------------------------------------------------------------------- pantallas

export interface SeguirPorraVistaProps {
  datos: ClasificacionPorraAdmin;
  onVolver?: () => void;
  /** Abre la confirmación. Sin datos de escrutinio el botón está desactivado. */
  onFinalizar?: () => void;
  /** Error del último refresco: se muestra encima, sin perder la clasificación anterior. */
  errorRefresco?: string | null;
  /** Cuadro de confirmación, que va justo debajo de la cabecera cuando está abierto. */
  confirmacion?: React.ReactNode;
}

/** «Seguir porra»: clasificación en directo (o la final, si ya está finalizada). */
export function SeguirPorraVista({
  datos,
  onVolver,
  onFinalizar,
  errorRefresco,
  confirmacion,
}: SeguirPorraVistaProps) {
  const { resultado, clasificacion } = datos;
  const tipo = datos.porra.tipo;
  const lider = clasificacion?.filas[0];
  const hayDatos = clasificacion !== null;

  return (
    <section className="space-y-5">
      <CabeceraPorra
        datos={datos}
        onVolver={onVolver}
        accion={
          onFinalizar && datos.fuente === "directo" ? (
            <Boton variante="primario" onClick={onFinalizar} disabled={!hayDatos}>
              Finalizar porra
            </Boton>
          ) : undefined
        }
      />

      {confirmacion}

      {resultado.modo === "simulacion" && (
        <p className="text-sm text-ink-muted">
          Resultados simulados (escrutinio de 2023): sirven para probar la porra, no son los del
          29N.
        </p>
      )}

      <UltimaActualizacion
        fecha={hayDatos ? resultado.actualizadoEn : null}
        porcEscrutado={hayDatos ? resultado.porcEscrutado : undefined}
        desactualizado={resultado.stale}
      />

      {errorRefresco && <EstadoError titulo={errorRefresco} />}

      {!hayDatos && datos.motivoSinDatos === "sin_escrutinio_oficial" ? (
        <EstadoVacio titulo="Los resultados oficiales aún no están disponibles">
          El escrutinio empieza el 29 de noviembre a partir de las 20:00, al cerrar los colegios. La
          clasificación aparecerá en cuanto haya datos; no hace falta hacer nada, esta página se
          actualiza sola.
        </EstadoVacio>
      ) : !hayDatos ? (
        <EstadoVacio titulo="Aún sin datos">
          La clasificación aparece en cuanto haya escaños asignados en el escrutinio. Esta página se
          actualiza sola.
        </EstadoVacio>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Tarjeta>
              <Cifra etiqueta="Escrutado" valor={formatPorcentaje(resultado.porcEscrutado)} />
            </Tarjeta>
            <Tarjeta>
              <Cifra etiqueta="Participantes" valor={formatNumero(datos.participantes)} />
            </Tarjeta>
            <Tarjeta className="col-span-2 sm:col-span-1">
              <Cifra
                etiqueta="Va ganando"
                valor={lider ? lider.nombre : "—"}
                detalle={lider ? `${formatPuntos(lider.puntos)} pts` : undefined}
              />
            </Tarjeta>
          </div>

          <div className="grid gap-5 lg:grid-cols-5">
            <Tarjeta
              titulo="Clasificación"
              extra="Pulsa una fila para ver su apuesta"
              className="lg:col-span-3"
            >
              <ListaClasificacion tipo={tipo} filas={clasificacion.filas} />
              <div className="mt-3 border-t border-line pt-3">
                <ComoSePuntua tipo={tipo} />
              </div>
            </Tarjeta>
            <div className="lg:col-span-2">
              <ResultadoReal tipo={tipo} porOpcion={resultado.porOpcion} titulo="Resultado ahora" />
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export interface ConfirmarFinalizarProps {
  porcEscrutado: number;
  onConfirmar: () => void;
  onCancelar: () => void;
  enviando?: boolean;
  error?: string | null;
}

/** Confirmación en la propia página (nunca `confirm()`): avisa del % escrutado y de que no hay vuelta atrás. */
export function ConfirmarFinalizar({
  porcEscrutado,
  onConfirmar,
  onCancelar,
  enviando = false,
  error,
}: ConfirmarFinalizarProps) {
  const incompleto = porcEscrutado < 100;
  return (
    <Tarjeta titulo="¿Finalizar la porra ahora?">
      <div className="space-y-3 text-sm">
        <p>
          Se guardan el resultado y la clasificación con el{" "}
          <strong className="tabular-nums">{formatPorcentaje(porcEscrutado)}</strong> escrutado y la
          porra se cierra. <strong>No se puede deshacer.</strong>
        </p>
        {incompleto && (
          <Insignia tono="aviso">
            El escrutinio aún no ha terminado: el resultado puede cambiar
          </Insignia>
        )}
        {error && <EstadoError titulo={error} />}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Boton variante="fantasma" onClick={onCancelar} disabled={enviando}>
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            onClick={onConfirmar}
            cargando={enviando}
            textoCargando="Finalizando…"
          >
            Sí, finalizar
          </Boton>
        </div>
      </div>
    </Tarjeta>
  );
}

const MEDALLA = ["1.º", "2.º", "3.º"] as const;

/** Pantalla de resultados finales: podio, clasificación completa y resultado congelado. */
export function ResultadosFinalesVista({
  datos,
  onVolver,
}: {
  datos: ClasificacionPorraAdmin;
  onVolver?: () => void;
}) {
  const tipo = datos.porra.tipo;
  const filas = datos.clasificacion?.filas ?? [];
  const podio = filas.filter((f) => f.puesto <= 3).slice(0, 3);

  return (
    <section className="space-y-5">
      <CabeceraPorra datos={datos} onVolver={onVolver} />
      {datos.finalizadaEn && (
        <p className="text-sm text-ink-muted tabular-nums">
          Resultado con el {formatPorcentaje(datos.resultado.porcEscrutado)} escrutado, congelado a
          las <time dateTime={datos.finalizadaEn}>{formatHora(datos.finalizadaEn)}</time>.
        </p>
      )}

      {podio.length > 0 && (
        <ol className="grid gap-3 sm:grid-cols-3" aria-label="Podio">
          {podio.map((f) => (
            <li
              key={f.participacionId}
              className={`rounded-xl border bg-surface p-4 sm:p-5 ${
                f.puesto === 1 ? "border-ink" : "border-line"
              }`}
            >
              <p className="text-sm font-semibold text-ink-muted">
                {MEDALLA[f.puesto - 1] ?? puestoTexto(f.puesto)}
              </p>
              <p className="mt-1 truncate text-xl font-bold">{f.nombre}</p>
              <p className="tabular-nums">
                <span className="text-3xl font-bold">{formatPuntos(f.puntos)}</span>
                <span className="ml-1 text-sm text-ink-muted">pts</span>
              </p>
              {f.nota && <p className="mt-2 text-sm text-ink-muted">«{f.nota}»</p>}
            </li>
          ))}
        </ol>
      )}

      <div className="grid gap-5 lg:grid-cols-5">
        <Tarjeta titulo="Clasificación final" className="lg:col-span-3">
          <ListaClasificacion tipo={tipo} filas={filas} />
          <div className="mt-3 border-t border-line pt-3">
            <ComoSePuntua tipo={tipo} />
          </div>
        </Tarjeta>
        <div className="lg:col-span-2">
          <ResultadoReal
            tipo={tipo}
            porOpcion={datos.resultado.porOpcion}
            titulo="Resultado final"
            extra={`${formatPorcentaje(datos.resultado.porcEscrutado)} escrutado`}
          />
        </div>
      </div>
    </section>
  );
}
