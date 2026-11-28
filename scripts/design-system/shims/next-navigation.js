// next/navigation fuera de Next: la ruta activa se fija con window.E29N_RUTA (por defecto "/").
export function usePathname() {
  return (typeof window !== "undefined" && window.E29N_RUTA) || "/";
}
