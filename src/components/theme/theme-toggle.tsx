"use client";

import { fijarTema, useTema } from "./tema";

export function ThemeToggle() {
  const tema = useTema();
  const siguiente = tema === "oscuro" ? "claro" : "oscuro";

  return (
    <button
      type="button"
      onClick={() => fijarTema(siguiente)}
      aria-label={`Cambiar a tema ${siguiente}`}
      title={`Cambiar a tema ${siguiente}`}
      className="inline-flex size-11 items-center justify-center rounded-md sm:size-9 text-ink-muted hover:bg-surface-2 hover:text-ink"
    >
      {/* Luna en claro, sol en oscuro. suppressHydrationWarning: en el servidor siempre es "claro". */}
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        suppressHydrationWarning
      >
        {tema === "oscuro" ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        )}
      </svg>
    </button>
  );
}
