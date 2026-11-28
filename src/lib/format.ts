/** Formato de cifras y horas en español de España, idéntico en servidor y cliente. */

const ZONA = "Europe/Madrid";

const enteros = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0, useGrouping: true });
const decimales = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const hora = new Intl.DateTimeFormat("es-ES", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: ZONA,
});

/** 24952447 -> "24.952.447". Agrupa también los números de 4 cifras ("1.234"). */
export function formatNumero(n: number): string {
  // es-ES no agrupa los números de 4 cifras por defecto (minimumGroupingDigits = 2).
  if (Math.abs(n) >= 1000 && Math.abs(n) < 10000) {
    const s = Math.round(Math.abs(n)).toString();
    return `${n < 0 ? "-" : ""}${s.slice(0, 1)}.${s.slice(1)}`;
  }
  return enteros.format(n);
}

/** 45.27 -> "45,3 %". */
export function formatPorcentaje(n: number): string {
  return `${decimales.format(n)} %`;
}

/** Diferencia con signo: 3 -> "+3", -2 -> "−2", 0 -> "=". Para porcentajes, `pct: true`. */
export function formatDelta(n: number, { pct = false }: { pct?: boolean } = {}): string {
  if (n === 0) return "=";
  const abs = Math.abs(n);
  const cuerpo = pct ? formatPorcentaje(abs).replace(" %", " p.") : formatNumero(abs);
  return `${n > 0 ? "+" : "−"}${cuerpo}`;
}

/** Hora peninsular: "21:34:05". */
export function formatHora(fecha: Date | string): string {
  return hora.format(typeof fecha === "string" ? new Date(fecha) : fecha);
}
