import { formatNumero } from "@/lib/format";

interface ContadorRepartoProps {
  asignados: number;
  total: number;
}

const ICONOS = {
  completo:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.2 14.2-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4-7 7z",
  exceso: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z",
};

/**
 * Estado del reparto de escaños de una porra: cuántos van, cuántos faltan o sobran.
 * Completo → good; pasado → critical; faltan → neutro. Siempre con texto (y icono en los estados).
 */
export function ContadorReparto({ asignados, total }: ContadorRepartoProps) {
  const diferencia = total - asignados;
  const estado = diferencia === 0 ? "completo" : diferencia < 0 ? "exceso" : "faltan";
  const mensaje =
    estado === "completo"
      ? "Reparto completo"
      : estado === "exceso"
        ? `Te pasas por ${formatNumero(-diferencia)}`
        : `Faltan ${formatNumero(diferencia)}`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm tabular-nums"
    >
      <span>
        <span className="text-lg font-semibold">{formatNumero(asignados)}</span>
        <span className="text-ink-muted"> de {formatNumero(total)} escaños</span>
      </span>
      <span
        className={`inline-flex items-center gap-1 font-medium ${
          estado === "completo"
            ? "text-good-ink"
            : estado === "exceso"
              ? "text-critical-ink"
              : "text-ink-muted"
        }`}
      >
        {estado !== "faltan" && (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className={`size-4 shrink-0 ${estado === "completo" ? "text-good" : "text-critical"}`}
            fill="currentColor"
          >
            <path d={ICONOS[estado]} />
          </svg>
        )}
        {mensaje}
      </span>
    </div>
  );
}
