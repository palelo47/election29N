import type { ChangeEvent, HTMLInputTypeAttribute } from "react";

interface CampoTextoProps {
  id: string;
  etiqueta: string;
  valor: string;
  onCambio: (valor: string) => void;
  /** "textarea" para textos largos (nota). */
  tipo?: HTMLInputTypeAttribute | "textarea";
  /** Máximo de caracteres; muestra el contador «12/280». */
  max?: number;
  ayuda?: string;
  /** Mensaje de error del campo (con icono, en critical-ink). */
  error?: string;
  placeholder?: string;
  autoComplete?: string;
  obligatorio?: boolean;
  deshabilitado?: boolean;
}

/**
 * Campo de formulario con etiqueta, ayuda, contador y error. Texto a 16 px para que el móvil
 * no haga zoom al enfocar.
 */
export function CampoTexto({
  id,
  etiqueta,
  valor,
  onCambio,
  tipo = "text",
  max,
  ayuda,
  error,
  placeholder,
  autoComplete,
  obligatorio = false,
  deshabilitado = false,
}: CampoTextoProps) {
  const idAyuda = ayuda ? `${id}-ayuda` : undefined;
  const idError = error ? `${id}-error` : undefined;
  const describedBy = [idAyuda, idError].filter(Boolean).join(" ") || undefined;
  const clases = `w-full rounded-md border bg-surface px-3 py-2.5 text-base text-ink placeholder:text-ink-muted disabled:opacity-50 ${
    error ? "border-critical" : "border-line"
  }`;
  const comun = {
    id,
    value: valor,
    maxLength: max,
    placeholder,
    required: obligatorio,
    disabled: deshabilitado,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onCambio(e.target.value),
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {etiqueta}
          {!obligatorio && <span className="font-normal text-ink-muted"> (opcional)</span>}
        </label>
        {max !== undefined && (
          <span className="text-xs text-ink-muted tabular-nums" aria-hidden="true">
            {valor.length}/{max}
          </span>
        )}
      </div>
      {tipo === "textarea" ? (
        <textarea {...comun} rows={3} className={`${clases} resize-y`} />
      ) : (
        <input {...comun} type={tipo} autoComplete={autoComplete} className={clases} />
      )}
      {ayuda && (
        <p id={idAyuda} className="text-sm text-ink-muted">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={idError} className="flex items-center gap-1 text-sm text-critical-ink">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-4 shrink-0 text-critical"
            fill="currentColor"
          >
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
          </svg>
          {error}
        </p>
      )}
    </div>
  );
}
