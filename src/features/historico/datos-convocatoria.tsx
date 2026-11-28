import { Cifra, Tarjeta } from "@/components/ui";
import { formatDelta, formatNumero, formatPorcentaje } from "@/lib/format";
import {
  MAYORIA_ABSOLUTA,
  type ConvocatoriaIndice,
  type LinajePartido,
  type ResultadoConvocatoria,
} from "@/lib/historico/types";
import { calcularDeltaParticipacion, resumenMayoria } from "./historico-utils";

interface DatosConvocatoriaProps {
  convocatoria: ResultadoConvocatoria;
  anterior: ResultadoConvocatoria | null;
  indice: readonly ConvocatoriaIndice[];
  linajes: Readonly<Record<string, LinajePartido>>;
}

/**
 * Bloque «La convocatoria en cifras» (HI-01):
 * Rejilla de 2 columnas fijas (números de 8 cifras legibles a 390 px) y balance frente a 176.
 */
export function DatosConvocatoria({
  convocatoria,
  anterior,
  indice,
  linajes,
}: DatosConvocatoriaProps) {
  const { totales } = convocatoria;
  const participacionDelta = calcularDeltaParticipacion(convocatoria, anterior, indice);
  const mayoria = resumenMayoria(convocatoria, linajes);

  return (
    <Tarjeta titulo="La convocatoria en cifras" className="h-full">
      <div className="grid grid-cols-2 gap-4">
        <Cifra
          etiqueta="Participación"
          valor={formatPorcentaje(totales.participacion)}
          delta={
            participacionDelta ? formatDelta(participacionDelta.delta, { pct: true }) : undefined
          }
          detalle={participacionDelta ? `vs. ${participacionDelta.etiquetaAnterior}` : undefined}
        />
        <Cifra etiqueta="Abstención" valor={formatNumero(totales.abstencion)} />
        <Cifra etiqueta="Censo" valor={formatNumero(totales.censo)} />
        <Cifra etiqueta="Votos válidos" valor={formatNumero(totales.votosValidos)} />
        <Cifra etiqueta="En blanco" valor={formatNumero(totales.votosBlancos)} />
        <Cifra etiqueta="Nulos" valor={formatNumero(totales.votosNulos)} />
      </div>

      {mayoria && (
        <p className="mt-4 border-t border-line pt-3 text-sm tabular-nums">
          <span className="font-semibold">
            {mayoria.siglas} {formatNumero(mayoria.escanos)} escaños
          </span>
          <span className="text-ink-muted">
            {mayoria.tieneMayoriaAbsoluta
              ? ` · mayoría absoluta (${MAYORIA_ABSOLUTA})`
              : ` · le faltaron ${formatNumero(mayoria.faltaParaMayoria)} para la mayoría absoluta (${MAYORIA_ABSOLUTA})`}
          </span>
        </p>
      )}
    </Tarjeta>
  );
}
