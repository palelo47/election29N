/**
 * Equivalencias entre agrupaciones de 2023 (catálogo 07-23) y del 29N 2026 (11-26).
 * La tabla 2023 → 2026 vive en src/lib/pactometro/types.ts (EQUIVALENCIA_2023); aquí, la inversa.
 */
import { EQUIVALENCIA_2023 } from "@/lib/pactometro/types";

const INVERSA = new Map<string, string[]>();
for (const [a2023, a2026] of Object.entries(EQUIVALENCIA_2023)) {
  INVERSA.set(a2026, [...(INVERSA.get(a2026) ?? []), a2023]);
}

/** Agrupaciones de 2023 que corresponden a una del 29N (vacío si no tiene equivalente). */
export function agrupaciones2023De(agrupacion2026: string): readonly string[] {
  return INVERSA.get(agrupacion2026) ?? [];
}
