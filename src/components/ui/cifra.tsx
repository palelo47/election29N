import type { ReactNode } from "react";

interface CifraProps {
  /** Qué mide: "Escrutado", "Participación"… */
  etiqueta: string;
  /** Valor ya formateado ("45,3 %", "137"). */
  valor: ReactNode;
  /**
   * Cambio frente a la referencia, ya formateado ("+3", "−1,2 p."). Va en tinta neutra:
   * en una elección subir o bajar no es "bueno" ni "malo".
   */
  delta?: string;
  /** Contexto del delta o del valor ("vs. 2023", "de 350"). */
  detalle?: string;
  /** Punto de color que identifica al partido; la sigla debe ir en `etiqueta`. */
  color?: string;
  /** "lg" para la cifra principal de una vista. */
  tamano?: "md" | "lg";
}

/** Cifra destacada (stat tile): etiqueta, valor grande y, opcionalmente, su variación. */
export function Cifra({ etiqueta, valor, delta, detalle, color, tamano = "md" }: CifraProps) {
  const direccion = delta?.startsWith("+") ? "▲" : delta?.startsWith("−") ? "▼" : null;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="flex items-center gap-1.5 text-sm text-ink-muted">
        {color && (
          <span
            aria-hidden="true"
            className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-line"
            style={{ backgroundColor: color }}
          />
        )}
        <span className="truncate">{etiqueta}</span>
      </span>
      <span
        className={`font-semibold tracking-tight tabular-nums ${tamano === "lg" ? "text-4xl sm:text-5xl" : "text-2xl sm:text-3xl"}`}
      >
        {valor}
      </span>
      {(delta || detalle) && (
        <span className="text-sm text-ink-muted tabular-nums">
          {delta && (
            <span className="font-medium text-ink">
              {direccion && (
                <span aria-hidden="true" className="mr-0.5 text-xs">
                  {direccion}
                </span>
              )}
              {delta}
            </span>
          )}
          {delta && detalle && " "}
          {detalle}
        </span>
      )}
    </div>
  );
}
