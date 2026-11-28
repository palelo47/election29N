"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

interface DialogoProps {
  abierto: boolean;
  /** Se llama al cerrar con el botón, con Esc o pulsando fuera. */
  onCerrar: () => void;
  titulo: ReactNode;
  /** Debajo del título (p. ej. una Insignia). */
  subtitulo?: ReactNode;
  children: ReactNode;
}

/**
 * Diálogo modal del sistema: hoja inferior en móvil y ventana centrada desde 640 px, sobre
 * `bg-scrim`. Usa <dialog> nativo con showModal(): el resto de la página queda inerte, el foco
 * entra en el diálogo y vuelve al cerrar, y Esc cierra.
 */
export function Dialogo({ abierto, onCerrar, titulo, subtitulo, children }: DialogoProps) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const contenidoRef = useRef<HTMLDivElement | null>(null);
  const idTitulo = useId();
  const onCerrarRef = useRef(onCerrar);
  useEffect(() => {
    onCerrarRef.current = onCerrar;
  }, [onCerrar]);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (abierto && !dlg.open) {
      dlg.showModal();
      // showModal() enfoca el primer control (el botón de cerrar); llevamos el foco al contenido.
      contenidoRef.current?.focus();
    }
    if (!abierto && dlg.open) dlg.close();
  }, [abierto]);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    const alCancelar = (e: Event) => {
      e.preventDefault(); // Esc: el estado lo controla el padre.
      onCerrarRef.current();
    };
    dlg.addEventListener("cancel", alCancelar);
    return () => dlg.removeEventListener("cancel", alCancelar);
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onClick={(e) => {
        // Un clic en el fondo (fuera del panel) llega al propio <dialog>.
        if (e.target === e.currentTarget) onCerrar();
      }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85vh] w-full max-w-full overflow-hidden rounded-t-2xl border-t border-line bg-surface p-0 text-ink backdrop:bg-scrim sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg sm:rounded-xl sm:border"
    >
      <div className="flex max-h-[85vh] flex-col">
        <div
          aria-hidden="true"
          className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden"
        />
        <header className="flex shrink-0 items-start justify-between gap-3 px-4 pt-3 sm:px-5 sm:pt-5">
          <div className="min-w-0 space-y-1">
            <h2 id={idTitulo} className="text-xl font-bold tracking-tight">
              {titulo}
            </h2>
            {subtitulo}
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onCerrar}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-2 hover:text-ink"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        {/* Al abrir, el foco va al contenido (no al botón de cerrar): se lee y se desplaza con
            el teclado, y Tab llega al botón. */}
        <div
          ref={contenidoRef}
          tabIndex={-1}
          className="min-h-0 overflow-y-auto px-4 pt-3 pb-6 outline-none sm:px-5 sm:pb-5"
        >
          {children}
        </div>
      </div>
    </dialog>
  );
}
