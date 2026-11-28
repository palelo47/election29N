import { ESCANOS_CONGRESO, mayoriaAbsoluta } from "@/lib/electoral/mayorias";
import { formatNumero } from "@/lib/format";
import type {
  PactoPredefinido,
  PartidoPactometro,
  ResultadoPactometro,
  SeleccionPactometro,
} from "@/lib/pactometro";
import { colorPartido, type Tema } from "@/lib/partidos/colores";
import { ordenarIdeologicamente } from "@/lib/partidos/orden";

export interface TokensPactometro {
  surface: string;
  surface2: string;
  ink: string;
  inkMuted: string;
  line: string;
}

export const TOKENS_PACTOMETRO_DEFECTO: Readonly<Record<Tema, TokensPactometro>> = {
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

export interface PorcionMedidor {
  clave: string | null;
  name: string;
  value: number;
  bloque: "si" | "resto" | "no";
  color: string;
  opacity: number;
}

/**
 * Construye las porciones del medidor semicircular (180° → 0°):
 * - Izquierda: partidos en «Sí» (color oficial ajustado al tema, opacidad 100 %).
 * - Centro: escaños en abstención o sin decidir («Resto», en `surface-2`).
 * - Derecha: partidos en «No» (color oficial ajustado al tema, opacidad 55 %).
 */
export function construirPorcionesMedidor(
  partidos: readonly PartidoPactometro[],
  seleccion: SeleccionPactometro,
  resultado: ResultadoPactometro,
  tema: Tema,
  tokens: TokensPactometro,
  totalEscanos = ESCANOS_CONGRESO,
): PorcionMedidor[] {
  const ordenados = ordenarIdeologicamente(
    partidos.filter((p) => p.escanos > 0),
    (p) => p.clave,
  );

  const porciones: PorcionMedidor[] = [];

  for (const p of ordenados) {
    if (seleccion[p.clave] !== "si") continue;
    porciones.push({
      clave: p.clave,
      name: p.siglas,
      value: p.escanos,
      bloque: "si",
      color: colorPartido(p.clave, p.color, tema),
      opacity: 1,
    });
  }

  const resto = Math.max(0, totalEscanos - resultado.si - resultado.no);
  if (resto > 0 || (resultado.si === 0 && resultado.no === 0)) {
    porciones.push({
      clave: null,
      name: "Resto",
      value: resto > 0 ? resto : totalEscanos,
      bloque: "resto",
      color: tokens.surface2,
      opacity: 1,
    });
  }

  for (const p of ordenados) {
    if (seleccion[p.clave] !== "no") continue;
    porciones.push({
      clave: p.clave,
      name: p.siglas,
      value: p.escanos,
      bloque: "no",
      color: colorPartido(p.clave, p.color, tema),
      opacity: 0.55,
    });
  }

  return porciones;
}

export interface DescripcionDesenlace {
  tono: "bien" | "aviso" | "neutro";
  insignia: string;
  titular: string;
  detalle: string;
  textoAccesible: string;
}

function pluralEscanos(n: number): string {
  return n === 1 ? "1 escaño" : `${formatNumero(n)} escaños`;
}

/** Redacta el texto neutro y accesible del panel de resultado según PM-01 / PM-02. */
export function describirDesenlace(
  resultado: ResultadoPactometro,
  totalEscanos = ESCANOS_CONGRESO,
): DescripcionDesenlace {
  const mayoria = mayoriaAbsoluta(totalEscanos);

  if (resultado.si === 0 && resultado.no === 0 && resultado.abstencion === 0) {
    const detalle =
      "Pulsa Sí, Abst. o No en cada partido o elige un pacto rápido para simular la investidura.";
    return {
      tono: "neutro",
      insignia: "Sin selección",
      titular: "Selecciona partidos para empezar",
      detalle,
      textoAccesible: `Sin selección: 0 síes, 0 noes, 0 abstenciones, ${pluralEscanos(resultado.sinDecidir)} sin decidir. Mayoría absoluta en ${formatNumero(mayoria)}.`,
    };
  }

  if (resultado.desenlace === "primera") {
    const verbo =
      resultado.si === mayoria
        ? `alcanzan los ${formatNumero(mayoria)} escaños`
        : `superan los ${formatNumero(mayoria)} escaños`;
    const titular = "Mayoría absoluta en primera votación";
    const detalle = `${formatNumero(resultado.si)} síes ${verbo} de la mayoría absoluta (${formatNumero(resultado.no)} noes, ${formatNumero(resultado.abstencion)} abstenciones).`;
    return {
      tono: "bien",
      insignia: "1.ª votación",
      titular,
      detalle,
      textoAccesible: `${titular}. ${detalle}`,
    };
  }

  if (resultado.desenlace === "segunda") {
    const titular = "Sale adelante en segunda votación";
    const detalle = `Faltan ${pluralEscanos(resultado.faltanParaMayoria)} para la mayoría absoluta (${formatNumero(mayoria)}), pero los síes (${formatNumero(resultado.si)}) superan a los noes (${formatNumero(resultado.no)}).`;
    return {
      tono: "aviso",
      insignia: "2.ª votación",
      titular,
      detalle,
      textoAccesible: `${titular}. ${detalle}`,
    };
  }

  const titular = "No sale adelante";
  const detalle = `Los síes (${formatNumero(resultado.si)}) no superan a los noes (${formatNumero(resultado.no)}). Faltan ${pluralEscanos(resultado.faltanParaMayoria)} para la mayoría absoluta (${formatNumero(mayoria)}).`;
  return {
    tono: "neutro",
    insignia: "Sin mayoría",
    titular,
    detalle,
    textoAccesible: `${titular}. ${detalle}`,
  };
}

export interface PartidosAgrupados {
  si: PartidoPactometro[];
  no: PartidoPactometro[];
  abstencion: PartidoPactometro[];
  sinDecidir: PartidoPactometro[];
}

export function agruparPartidosPorVoto(
  partidos: readonly PartidoPactometro[],
  seleccion: SeleccionPactometro,
): PartidosAgrupados {
  const grupos: PartidosAgrupados = {
    si: [],
    no: [],
    abstencion: [],
    sinDecidir: [],
  };
  for (const p of partidos) {
    const voto = seleccion[p.clave];
    if (voto === "si") grupos.si.push(p);
    else if (voto === "no") grupos.no.push(p);
    else if (voto === "abstencion") grupos.abstencion.push(p);
    else grupos.sinDecidir.push(p);
  }
  return grupos;
}

/** Título limpio para el modo pantalla grande (`?pantalla=1`). */
export function construirTituloPantallaGrande(
  pactoActivo: PactoPredefinido | null,
  partidos: readonly PartidoPactometro[],
  seleccion: SeleccionPactometro,
): string {
  if (pactoActivo) {
    return `Pactómetro · ${pactoActivo.nombre}`;
  }
  const siglasSi = partidos.filter((p) => seleccion[p.clave] === "si").map((p) => p.siglas);
  if (siglasSi.length === 0) return "Pactómetro";
  if (siglasSi.length <= 4) return `Pactómetro · ${siglasSi.join(" + ")}`;
  return `Pactómetro · ${siglasSi.slice(0, 4).join(" + ")} + ${siglasSi.length - 4} más`;
}
