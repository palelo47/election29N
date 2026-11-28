import { formatHora, formatPorcentaje } from "@/lib/format";

interface UltimaActualizacionProps {
  /** Hora del dato (ISO 8601). null = todavía no hay datos. */
  fecha: string | null;
  /** % de mesas escrutadas, si aplica. */
  porcEscrutado?: number;
  /** true si es el último dato bueno porque la fuente falla (ver ADR 0004). */
  desactualizado?: boolean;
}

/** Marca de frescura del dato: "Actualizado 21:34:05 · 45,3 % escrutado". */
export function UltimaActualizacion({
  fecha,
  porcEscrutado,
  desactualizado = false,
}: UltimaActualizacionProps) {
  if (!fecha) {
    return <span className="text-sm text-ink-muted">Sin datos todavía</span>;
  }
  const hora = formatHora(fecha);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 text-sm text-ink-muted tabular-nums">
      {desactualizado ? (
        <span className="inline-flex items-center gap-1 font-medium text-warning-ink">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="currentColor">
            <path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z" />
          </svg>
          Sin actualizar desde <time dateTime={fecha}>{hora}</time>
        </span>
      ) : (
        <span>
          Actualizado <time dateTime={fecha}>{hora}</time>
        </span>
      )}
      {porcEscrutado !== undefined && (
        <>
          <span aria-hidden="true">·</span>
          <span>{formatPorcentaje(porcEscrutado)} escrutado</span>
        </>
      )}
    </span>
  );
}
