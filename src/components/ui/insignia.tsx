import type { ReactNode } from "react";

export type TonoInsignia = "neutro" | "bien" | "aviso" | "error";

interface InsigniaProps {
  /** "neutro" para modos y etiquetas; los demás solo para el estado del dato o del sistema. */
  tono?: TonoInsignia;
  children: ReactNode;
}

const TINTA: Record<TonoInsignia, string> = {
  neutro: "text-ink",
  bien: "text-good-ink",
  aviso: "text-warning-ink",
  error: "text-critical-ink",
};

const ICONO: Record<Exclude<TonoInsignia, "neutro">, { color: string; path: string }> = {
  // Círculo con check, triángulo de aviso, círculo con exclamación (24×24, relleno).
  bien: {
    color: "text-good",
    path: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.2 14.2-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4-7 7z",
  },
  aviso: { color: "text-warning", path: "M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z" },
  error: {
    color: "text-critical",
    path: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z",
  },
};

/**
 * Etiqueta corta sobre surface-2: un modo ("Simulación · 2023", "Directo") o un estado
 * ("Operativo", "Degradado"). Los tonos de estado llevan siempre icono además del color.
 */
export function Insignia({ tono = "neutro", children }: InsigniaProps) {
  const icono = tono === "neutro" ? null : ICONO[tono];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold ${TINTA[tono]}`}
    >
      {icono && (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={`size-3.5 shrink-0 ${icono.color}`}
          fill="currentColor"
        >
          <path d={icono.path} />
        </svg>
      )}
      {children}
    </span>
  );
}
