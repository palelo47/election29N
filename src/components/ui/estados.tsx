import type { ReactNode } from "react";

/** Bloque de carga (skeleton). `alto` en clases de Tailwind, p. ej. "h-40". */
export function Cargando({
  etiqueta = "Cargando…",
  alto = "h-32",
}: {
  etiqueta?: string;
  alto?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`w-full animate-pulse rounded-lg bg-surface-2 ${alto}`}
    >
      <span className="sr-only">{etiqueta}</span>
    </div>
  );
}

interface EstadoErrorProps {
  titulo?: string;
  children?: ReactNode;
  /** Si se pasa, muestra el botón "Reintentar". */
  onReintentar?: () => void;
}

/** Error recuperable: icono + texto (nunca solo color) y botón de reintento opcional. */
export function EstadoError({
  titulo = "No se han podido cargar los datos",
  children,
  onReintentar,
}: EstadoErrorProps) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-line bg-surface p-4"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="mt-0.5 size-5 shrink-0 text-critical"
        fill="currentColor"
      >
        <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
      </svg>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-medium text-critical-ink">{titulo}</p>
        {children && <div className="text-sm text-ink-muted">{children}</div>}
        {onReintentar && (
          <button
            type="button"
            onClick={onReintentar}
            className="mt-2 rounded-md border border-line px-3 py-1.5 text-sm font-medium hover:bg-surface-2"
          >
            Reintentar
          </button>
        )}
      </div>
    </div>
  );
}

/** Sin datos todavía (p. ej. antes de las 21:00). */
export function EstadoVacio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line p-6 text-center">
      <p className="font-medium">{titulo}</p>
      {children && <div className="mt-1 text-sm text-ink-muted">{children}</div>}
    </div>
  );
}
