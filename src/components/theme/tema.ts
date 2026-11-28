"use client";

import { useSyncExternalStore } from "react";
import type { Tema } from "@/lib/partidos/colores";
import { CLAVE_TEMA } from "./tema-script";

function leer(): Tema {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "oscuro" : "claro";
}

function suscribir(aviso: () => void): () => void {
  const obs = new MutationObserver(aviso);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}

/**
 * Tema activo en el cliente ("claro" | "oscuro"). En el servidor devuelve "claro".
 * Lo usan los gráficos (ECharts pinta en canvas y no ve las variables CSS).
 */
export function useTema(): Tema {
  return useSyncExternalStore(suscribir, leer, () => "claro");
}

export function fijarTema(tema: Tema): void {
  const valor = tema === "oscuro" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", valor);
  try {
    localStorage.setItem(CLAVE_TEMA, valor);
  } catch {
    // Sin almacenamiento (modo privado): el tema dura lo que la pestaña.
  }
}
