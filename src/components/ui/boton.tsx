import type { ButtonHTMLAttributes, ReactNode } from "react";

export type VarianteBoton = "primario" | "secundario" | "peligro" | "fantasma";

interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** "primario": la acción principal de la vista (una por pantalla). "peligro": borrar o cerrar. */
  variante?: VarianteBoton;
  /** "md" = 44 px de alto (táctil); "sm" = 36 px para acciones secundarias en listas. */
  tamano?: "md" | "sm";
  /** Desactiva el botón y muestra el texto de carga (evita el doble envío). */
  cargando?: boolean;
  textoCargando?: string;
  anchoCompleto?: boolean;
  children: ReactNode;
}

const VARIANTES: Record<VarianteBoton, string> = {
  primario: "bg-ink text-plane hover:opacity-90",
  secundario: "border border-line bg-surface text-ink hover:bg-surface-2",
  peligro: "border border-line bg-surface text-critical-ink hover:bg-surface-2",
  fantasma: "text-ink-muted hover:bg-surface-2 hover:text-ink",
};

/** Botón del sistema: neutro (ink), con estado de carga y altura táctil. */
export function Boton({
  variante = "secundario",
  tamano = "md",
  cargando = false,
  textoCargando = "Enviando…",
  anchoCompleto = false,
  disabled,
  type = "button",
  className = "",
  children,
  ...rest
}: BotonProps) {
  return (
    <button
      type={type}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-md font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-50 ${
        tamano === "md" ? "h-11 px-4 text-base" : "h-9 px-3 text-sm"
      } ${anchoCompleto ? "w-full" : ""} ${VARIANTES[variante]} ${className}`}
      {...rest}
    >
      {cargando ? textoCargando : children}
    </button>
  );
}
