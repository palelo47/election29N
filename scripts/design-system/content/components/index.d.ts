// Tipos de los componentes de window.E29N (documentación; fuente: src/components).
import type { ReactNode } from "react";

export type SiteNavProps = Record<string, never>;
export interface TarjetaProps {
  /** h2 de la tarjeta. */
  titulo?: ReactNode;
  /** A la derecha del título; normalmente <UltimaActualizacion>. */
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
}
export interface CifraProps {
  /** Qué mide: "Escrutado", "Participación", o la sigla del partido. */
  etiqueta: string;
  /** Valor ya formateado ("45,3 %", "137"). */
  valor: ReactNode;
  /** Variación ya formateada ("+4", "−3", "=", "−3,8 p."); tinta neutra. */
  delta?: string;
  /** Referencia ("vs. 2023", "de 350"). */
  detalle?: string;
  /** Color del partido (colorPartido); solo junto a una sigla. */
  color?: string;
  tamano?: "md" | "lg";
}
export interface ElementoLeyenda {
  id: string;
  etiqueta: string;
  color: string;
  valor?: string;
}
export interface LeyendaProps {
  elementos: readonly ElementoLeyenda[];
  titulo?: string;
  className?: string;
}
export interface UltimaActualizacionProps {
  /** ISO 8601; null = sin datos todavía. */
  fecha: string | null;
  porcEscrutado?: number;
  /** Último dato bueno porque la fuente falla. */
  desactualizado?: boolean;
}
export interface InsigniaProps {
  /** "neutro" para modos y etiquetas; "bien" | "aviso" | "error" solo para estados (llevan icono). */
  tono?: "neutro" | "bien" | "aviso" | "error";
  children: ReactNode;
}
export interface BotonProps {
  variante?: "primario" | "secundario" | "peligro" | "fantasma";
  tamano?: "md" | "sm";
  cargando?: boolean;
  textoCargando?: string;
  anchoCompleto?: boolean;
  disabled?: boolean;
  type?: "button" | "submit";
  onClick?: () => void;
  children: ReactNode;
}
export interface CampoTextoProps {
  id: string;
  etiqueta: string;
  valor: string;
  onCambio: (valor: string) => void;
  tipo?: "text" | "password" | "textarea" | "datetime-local" | string;
  max?: number;
  ayuda?: string;
  error?: string;
  placeholder?: string;
  autoComplete?: string;
  obligatorio?: boolean;
  deshabilitado?: boolean;
}
export interface FilaEscanosProps {
  id: string;
  siglas: string;
  nombre?: string;
  /** Color ya resuelto con colorPartido(). */
  color: string;
  valor: number;
  max: number;
  onCambio: (valor: number) => void;
  deshabilitado?: boolean;
}
export interface ContadorRepartoProps {
  asignados: number;
  total: number;
}
export interface CargandoProps {
  etiqueta?: string;
  /** Clase de altura de Tailwind: "h-16", "h-40"… */
  alto?: string;
}
export interface EstadoErrorProps {
  titulo?: string;
  children?: ReactNode;
  onReintentar?: () => void;
}
export interface EstadoVacioProps {
  titulo: string;
  children?: ReactNode;
}
export type ThemeToggleProps = Record<string, never>;

export declare function SiteNav(props: SiteNavProps): JSX.Element;
export declare function Tarjeta(props: TarjetaProps): JSX.Element;
export declare function Cifra(props: CifraProps): JSX.Element;
export declare function Leyenda(props: LeyendaProps): JSX.Element;
export declare function UltimaActualizacion(props: UltimaActualizacionProps): JSX.Element;
export declare function Insignia(props: InsigniaProps): JSX.Element;
export declare function Boton(props: BotonProps): JSX.Element;
export declare function CampoTexto(props: CampoTextoProps): JSX.Element;
export declare function FilaEscanos(props: FilaEscanosProps): JSX.Element;
export declare function ContadorReparto(props: ContadorRepartoProps): JSX.Element;
export declare function Cargando(props: CargandoProps): JSX.Element;
export declare function EstadoError(props: EstadoErrorProps): JSX.Element;
export declare function EstadoVacio(props: EstadoVacioProps): JSX.Element;
export declare function ThemeToggle(props: ThemeToggleProps): JSX.Element;

/** Color de una agrupación en un tema, con contraste ≥ 3:1 sobre surface. */
export declare function colorPartido(
  agrupacion: string,
  colorOficial: string | null | undefined,
  tema: "claro" | "oscuro",
): string;
/** Texto blanco o casi negro legible sobre un relleno. */
export declare function colorTextoSobre(fondo: string): "#ffffff" | "#0b0b0b";
export declare function contraste(a: string, b: string): number;
export declare function formatNumero(n: number): string;
export declare function formatPorcentaje(n: number): string;
export declare function formatDelta(n: number, opciones?: { pct?: boolean }): string;
export declare function formatHora(fecha: Date | string): string;

/** Tipos de porra (España 350, Catalunya 48) con sus opciones; ver src/lib/porras/types.ts. */
export declare const TIPOS_PORRA: Record<
  "espana" | "catalunya",
  {
    nombre: string;
    ambito: string;
    escanosTotales: number;
    opciones: {
      id: string;
      siglas: string;
      nombre: string;
      agrupaciones: string[] | "resto";
      colorOficial: string | null;
    }[];
  }
>;
export declare function escanosIniciales(tipo: "espana" | "catalunya"): Record<string, number>;
export declare function sumaEscanosPorra(
  tipo: "espana" | "catalunya",
  escanos: Record<string, number>,
): number;

/** Posiciones de los escaños en un semicírculo de radio 1 (y hacia arriba), de izquierda a derecha. */
export declare function posicionesHemiciclo(
  total: number,
  opciones?: { filas?: number; radioInterior?: number },
): { x: number; y: number; fila: number; angulo: number }[];
/** Asigna partidos (en el orden dado) a las posiciones; null si sobran posiciones. */
export declare function asignarEscanos(
  posiciones: { x: number; y: number }[],
  partidos: { id: string; escanos: number }[],
): (string | null)[];

/** Opacidad (0,4 · 0,6 · 0,8 · 1) según el % de voto del partido que lidera una provincia. */
export declare function opacidadPorVoto(porcentaje: number): number;
export declare const ESCALA_OPACIDAD: readonly {
  desde: number;
  hasta: number;
  opacidad: number;
  etiqueta: string;
}[];
/** Líder de una provincia: más escaños; empate → más votos; sin votos → null. */
export declare function liderProvincia(
  escanos: Record<string, number>,
  porcentajes: Record<string, number>,
): { agrupacion: string; escanos: number; porcentaje: number; empateEnEscanos: boolean } | null;
/** Ordena de izquierda a derecha según ORDEN_IDEOLOGICO_29N (agrupaciones 11-26). */
export declare function ordenarIdeologicamente<T>(
  items: readonly T[],
  agrupacionDe: (item: T) => string,
): T[];
export declare const ORDEN_IDEOLOGICO_29N: readonly { agrupacion: string; siglas: string }[];

export interface DialogoProps {
  abierto: boolean;
  /** Se llama al cerrar con el botón, con Esc o pulsando fuera. */
  onCerrar: () => void;
  titulo: ReactNode;
  subtitulo?: ReactNode;
  children: ReactNode;
}
/** Diálogo modal: hoja inferior en móvil, ventana centrada desde 640 px. */
export declare function Dialogo(props: DialogoProps): JSX.Element;
