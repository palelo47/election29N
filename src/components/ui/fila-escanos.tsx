interface FilaEscanosProps {
  /** Clave de la opción (para ids y aria). */
  id: string;
  siglas: string;
  /** Nombre completo; se muestra debajo de la sigla desde 640 px. */
  nombre?: string;
  /** Color ya resuelto con colorPartido(). */
  color: string;
  valor: number;
  /** Máximo permitido para esta fila (normalmente el total del tipo). */
  max: number;
  onCambio: (valor: number) => void;
  deshabilitado?: boolean;
}

function limitar(n: number, max: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(max, Math.max(0, Math.round(n)));
}

/**
 * Fila para repartir escaños: color + sigla, botones −/+ de 44 px y un campo numérico
 * (teclado numérico en móvil) para teclear la cifra directamente.
 */
export function FilaEscanos({
  id,
  siglas,
  nombre,
  color,
  valor,
  max,
  onCambio,
  deshabilitado = false,
}: FilaEscanosProps) {
  const boton =
    "inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-lg font-semibold text-ink hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="flex items-center gap-3 py-2">
      <label htmlFor={`escanos-${id}`} className="flex min-w-0 flex-1 items-center gap-2">
        <span
          aria-hidden="true"
          className="inline-block size-3 shrink-0 rounded-full ring-1 ring-line"
          style={{ backgroundColor: color }}
        />
        <span className="min-w-0">
          <span className="block truncate font-medium">{siglas}</span>
          {nombre && (
            <span className="hidden truncate text-sm text-ink-muted sm:block">{nombre}</span>
          )}
        </span>
      </label>
      <button
        type="button"
        className={boton}
        aria-label={`Quitar un escaño a ${siglas}`}
        disabled={deshabilitado || valor <= 0}
        onClick={() => onCambio(limitar(valor - 1, max))}
      >
        −
      </button>
      <input
        id={`escanos-${id}`}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        value={String(valor)}
        disabled={deshabilitado}
        onChange={(e) => onCambio(limitar(Number(e.target.value.replace(/\D/g, "") || 0), max))}
        className="h-11 w-16 rounded-md border border-line bg-surface text-center text-base font-semibold text-ink tabular-nums"
      />
      <button
        type="button"
        className={boton}
        aria-label={`Añadir un escaño a ${siglas}`}
        disabled={deshabilitado || valor >= max}
        onClick={() => onCambio(limitar(valor + 1, max))}
      >
        +
      </button>
    </div>
  );
}
