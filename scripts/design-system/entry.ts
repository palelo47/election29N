// Componentes que se exportan al sistema de diseño (window.E29N). Ver build.mjs.
export {
  Tarjeta,
  Cifra,
  Leyenda,
  Cargando,
  EstadoError,
  EstadoVacio,
  UltimaActualizacion,
  Insignia,
  Boton,
  CampoTexto,
  FilaEscanos,
  ContadorReparto,
  Dialogo,
} from "@/components/ui";
export { ThemeToggle } from "@/components/theme/theme-toggle";
export { SiteNav } from "@/components/site-nav";
export { colorPartido, colorTextoSobre, contraste } from "@/lib/partidos/colores";
export { formatNumero, formatPorcentaje, formatDelta, formatHora } from "@/lib/format";
export { TIPOS_PORRA, escanosIniciales, sumaEscanosPorra } from "@/lib/porras/types";
export { posicionesHemiciclo, asignarEscanos } from "@/lib/historico/hemiciclo";
export { opacidadPorVoto, liderProvincia, ESCALA_OPACIDAD } from "@/lib/dashboard/types";
export { ordenarIdeologicamente, ORDEN_IDEOLOGICO_29N } from "@/lib/partidos/orden";
export { calcularClasificacion, BLOQUE_DERECHA } from "@/lib/porras/scoring";
export {
  SeguirPorraVista,
  ConfirmarFinalizar,
  ResultadosFinalesVista,
} from "@/features/porras/clasificacion-vistas";
