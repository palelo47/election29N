import { opacidadPorVoto } from "@/lib/dashboard/types";
import { formatNombreAmbito, formatPorcentaje } from "@/lib/format";
import { COLOR_OTROS, colorPartido, normalizarHex, type Tema } from "@/lib/partidos/colores";
import type { MetaPartido, ResumenCircunscripcion } from "@/lib/sources/types";

export interface TokensMapa {
  surface: string;
  surface2: string;
  ink: string;
  inkMuted: string;
  line: string;
}

export const TOKENS_MAPA_DEFECTO: Record<Tema, TokensMapa> = {
  claro: {
    surface: "#ffffff",
    surface2: "#f1f1f1",
    ink: "#191919",
    inkMuted: "#666666",
    line: "#e7e7e7",
  },
  oscuro: {
    surface: "#191919",
    surface2: "#242424",
    ink: "#efefef",
    inkMuted: "#9c9c9c",
    line: "#303030",
  },
};

/** Convierte `#rrggbb` y opacidad `0..1` a `rgba(r, g, b, a)`. */
export function hexToRgba(hex: string, alpha: number): string {
  const norm = normalizarHex(hex);
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  const a = Math.max(0, Math.min(1, Math.round(alpha * 100) / 100));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function escapeHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function resolverColorAgrupacion(
  agrupacion: string,
  partidos: Readonly<Record<string, MetaPartido>>,
  tema: Tema,
): string {
  const meta = partidos[agrupacion];
  return colorPartido(agrupacion, meta?.color ?? COLOR_OTROS, tema);
}

export function resolverSiglaAgrupacion(
  agrupacion: string,
  partidos: Readonly<Record<string, MetaPartido>>,
): string {
  return partidos[agrupacion]?.siglas ?? agrupacion;
}

export interface DatoMapaProvincia {
  name: string;
  provincia: ResumenCircunscripcion;
  itemStyle: {
    areaColor: string;
    borderColor?: string;
    borderWidth?: number;
  };
}

/** Construye los 52 elementos de la serie `map` de ECharts según color de líder y escala de opacidad. */
export function construirDatosMapaProvincias(
  circunscripciones: readonly ResumenCircunscripcion[],
  partidos: Readonly<Record<string, MetaPartido>>,
  tema: Tema,
  tokens: TokensMapa = TOKENS_MAPA_DEFECTO[tema],
  provinciaSeleccionadaId?: string | null,
): DatoMapaProvincia[] {
  return circunscripciones.map((provincia) => {
    const seleccionada =
      Boolean(provinciaSeleccionadaId) &&
      (provincia.ambitoId === provinciaSeleccionadaId ||
        provincia.codigo === provinciaSeleccionadaId);

    if (!provincia.lider || provincia.porcEscrutado <= 0) {
      return {
        name: provincia.ambitoId,
        provincia,
        itemStyle: {
          areaColor: tokens.surface2,
          borderColor: seleccionada ? tokens.ink : tokens.inkMuted,
          borderWidth: seleccionada ? 1.5 : 0.6,
        },
      };
    }

    const baseColor = resolverColorAgrupacion(provincia.lider.agrupacion, partidos, tema);
    const opacidad = opacidadPorVoto(provincia.lider.porcentaje);

    return {
      name: provincia.ambitoId,
      provincia,
      itemStyle: {
        areaColor: hexToRgba(baseColor, opacidad),
        borderColor: seleccionada ? tokens.ink : tokens.surface,
        borderWidth: seleccionada ? 1.5 : 0.6,
      },
    };
  });
}

/** Genera el HTML seguro del tooltip de ECharts en formato español. */
export function formatearTooltipProvincia(
  provincia: ResumenCircunscripcion,
  partidos: Readonly<Record<string, MetaPartido>>,
): string {
  const nombre = escapeHtml(formatNombreAmbito(provincia.nombre));
  if (!provincia.lider || provincia.porcEscrutado <= 0) {
    return `<strong>${nombre}</strong><br/>Sin datos todavía`;
  }

  const sigla = escapeHtml(resolverSiglaAgrupacion(provincia.lider.agrupacion, partidos));
  const escanosTexto =
    provincia.escanosEnJuego === 1
      ? `${provincia.lider.escanos} de 1 escaño`
      : `${provincia.lider.escanos} de ${provincia.escanosEnJuego} escaños`;
  const pct = escapeHtml(formatPorcentaje(provincia.lider.porcentaje));
  const empate = provincia.lider.empateEnEscanos
    ? "<br/>Empate en escaños: desempata por votos"
    : "";

  return `<strong>${nombre}</strong><br/>${sigla}: ${escanosTexto} · ${pct}${empate}`;
}

/** Orden alfabético en español para la tabla accesible de provincias. */
export function ordenarProvinciasTabla(
  circunscripciones: readonly ResumenCircunscripcion[],
): ResumenCircunscripcion[] {
  return [...circunscripciones].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
