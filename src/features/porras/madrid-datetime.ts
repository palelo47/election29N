/**
 * Conversión entre ISO 8601 (UTC) y valor `datetime-local` en zona horaria Europe/Madrid.
 * Garantiza que «2026-11-29T20:00» en el selector siempre corresponda a las 20:00 de Madrid.
 */
const MADRID_TZ = "Europe/Madrid";

function partsInMadrid(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: MADRID_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) {
    map[p.type] = p.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
  };
}

export function isoAMadridInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "2026-11-29T20:00";
  const p = partsInMadrid(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

export function madridInputAIso(localValue: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localValue.trim());
  if (!match) return null;
  const [, yStr, mStr, dStr, hStr, minStr] = match;
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const hour = Number(hStr);
  const minute = Number(minStr);

  // Aproximación inicial en UTC + ajuste exacto con el desplazamiento real de Europe/Madrid
  const guessUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const madridAtGuess = partsInMadrid(new Date(guessUtcMs));
  const madridAsUtcMs = Date.UTC(
    madridAtGuess.year,
    madridAtGuess.month - 1,
    madridAtGuess.day,
    madridAtGuess.hour,
    madridAtGuess.minute,
    0,
    0,
  );
  const offsetMs = madridAsUtcMs - guessUtcMs;
  const resolved = new Date(guessUtcMs - offsetMs);
  return Number.isNaN(resolved.getTime()) ? null : resolved.toISOString();
}
