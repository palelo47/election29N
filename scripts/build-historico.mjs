#!/usr/bin/env node
/**
 * Pipeline reproducible de datos históricos de elecciones generales al Congreso (HI-03).
 *
 * Genera los ficheros estáticos que consume `/historico` (contrato en `src/lib/historico/types.ts`):
 *   - `data/static/historico/index.json`
 *   - `data/static/historico/linajes.json`
 *   - `data/static/historico/<MM-AA>.json` (07-23, 11-19, 04-19, 06-16, 12-15, 11-11)
 *
 * Fuentes oficiales del Ministerio del Interior (Ley 37/2007):
 *   - `07-23`: snapshot oficial 29N (`data/samples/29n/`) + opcional `data/raw/infoelectoral/02202307_MUNI/`
 *   - `11-19` .. `11-11`: ficheros `.DAT` oficiales de Infoelectoral (`03`, `05`, `06`, `07`, `08`)
 *     leídos de `data/raw/infoelectoral/02AAAAMM_MUNI/` o descargados del mirror público en GitHub.
 *
 * Uso:
 *   node scripts/build-historico.mjs                # genera las 6 convocatorias (descarga .DAT si faltan)
 *   node scripts/build-historico.mjs --offline      # usa solo los ficheros ya presentes en data/raw/
 *   node scripts/build-historico.mjs --only 11-19   # regenera solo una convocatoria (+ index y linajes)
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const HISTORICO_DIR = path.join(ROOT, "data", "static", "historico");
const RAW_DIR = path.join(ROOT, "data", "raw", "infoelectoral");
const SAMPLE_SCOPE_PATH = path.join(
  ROOT,
  "data",
  "samples",
  "29n",
  "getScopeData-espana-noche-provincias.json",
);
const SAMPLE_PARTIDOS_PATH = path.join(
  ROOT,
  "data",
  "samples",
  "29n",
  "getPartidosColorAgrup.json",
);

const MIRROR_BASE =
  "https://raw.githubusercontent.com/JaimeObregon/infoelectoral/master/files/congreso";
const DAT_PREFIXES = ["03", "05", "06", "07", "08"];
const UMBRAL_CONGRESO = 0.03;
const CANARIAS_PROVS = new Set(["35", "38"]);
const MIN_PCT_SIN_ESCANOS = 0.1;

/**
 * Convocatorias incluidas, de la más reciente a la más antigua.
 */
const CONVOCATORIAS = [
  {
    id: "07-23",
    yyyymm: "202307",
    fecha: "2023-07-23",
    etiquetaCorta: "23J",
    anio: "2023",
    titulo: "Generales 23J 2023",
    anterior: "11-19",
    source: "api29n",
  },
  {
    id: "11-19",
    yyyymm: "201911",
    fecha: "2019-11-10",
    etiquetaCorta: "10N",
    anio: "2019",
    titulo: "Generales 10N 2019",
    anterior: "04-19",
    source: "infoelectoral",
  },
  {
    id: "04-19",
    yyyymm: "201904",
    fecha: "2019-04-28",
    etiquetaCorta: "28A",
    anio: "2019",
    titulo: "Generales 28A 2019",
    anterior: "06-16",
    source: "infoelectoral",
  },
  {
    id: "06-16",
    yyyymm: "201606",
    fecha: "2016-06-26",
    etiquetaCorta: "26J",
    anio: "2016",
    titulo: "Generales 26J 2016",
    anterior: "12-15",
    source: "infoelectoral",
  },
  {
    id: "12-15",
    yyyymm: "201512",
    fecha: "2015-12-20",
    etiquetaCorta: "20D",
    anio: "2015",
    titulo: "Generales 20D 2015",
    anterior: "11-11",
    source: "infoelectoral",
  },
  {
    id: "11-11",
    yyyymm: "201111",
    fecha: "2011-11-20",
    etiquetaCorta: "20N",
    anio: "2011",
    titulo: "Generales 20N 2011",
    anterior: null,
    source: "infoelectoral",
  },
];

/**
 * Catálogo maestro de linajes (rebrandings, alianzas y equivalencias con 29N 2026 — catálogo 11-26).
 * Orden editorial de izquierda a derecha (`ordenHemiciclo`), coherente con HI-01 y `src/lib/partidos/orden.ts`.
 */
const LINAJES_BASE = {
  cup: {
    partidoId: "cup",
    siglas: "CUP-PR",
    nombre: "Candidatura d'Unitat Popular - Per la Ruptura",
    color: "#E0C900",
    ordenHemiciclo: 1,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
      detalle: "La CUP no presenta candidatura al Congreso el 29N de 2026.",
    },
  },
  iu: {
    partidoId: "iu",
    siglas: "IU",
    nombre: "Izquierda Unida",
    color: "#D91C24",
    ordenHemiciclo: 2,
    relacion2026: {
      tipo: "alianza",
      agrupaciones2026: ["13"],
      etiquetaCorta: "Hoy: FA",
      detalle: "Izquierda Unida concurre integrada en Frente Amplio (FA) en 2026.",
    },
  },
  podemos: {
    partidoId: "podemos",
    siglas: "Podemos",
    nombre: "Podemos y confluencias territoriales",
    color: "#6B2E83",
    ordenHemiciclo: 3,
    relacion2026: {
      tipo: "escision_o_reagrup",
      agrupaciones2026: ["12", "13", "77"],
      etiquetaCorta: "Hoy: Podemos + FA + Compromís",
      detalle:
        "En 2015 incluyó En Comú Podem, En Marea y Compromís-Podemos; en 2026 ese espacio concurre dividido en Podemos, FA y Compromís.",
    },
  },
  up: {
    partidoId: "up",
    siglas: "Unidas Podemos",
    nombre: "Unidas Podemos (incl. En Comú Podem y confluencias)",
    color: "#6B2E83",
    ordenHemiciclo: 4,
    relacion2026: {
      tipo: "escision_o_reagrup",
      agrupaciones2026: ["12", "13"],
      etiquetaCorta: "Hoy: Podemos + FA",
      detalle:
        "Unidos/Unidas Podemos y sus confluencias territoriales (ECP, En Común, En Marea) se reparten hoy entre Podemos y Frente Amplio.",
    },
  },
  sumar: {
    partidoId: "sumar",
    siglas: "SUMAR",
    nombre: "Sumar",
    color: "#FF0B57",
    ordenHemiciclo: 5,
    relacion2026: {
      tipo: "escision_o_reagrup",
      agrupaciones2026: ["13", "12", "77"],
      etiquetaCorta: "Hoy: FA + Podemos + Compromís",
      detalle:
        "La coalición de 2023 concurre en 2026 separada entre Frente Amplio, Podemos y Compromís.",
    },
  },
  "mas-pais": {
    partidoId: "mas-pais",
    siglas: "Más País",
    nombre: "Más País - Equo",
    color: "#0FDDC4",
    ordenHemiciclo: 6,
    relacion2026: {
      tipo: "alianza",
      agrupaciones2026: ["13"],
      etiquetaCorta: "Hoy: FA",
      detalle: "Integrado en el espacio de Frente Amplio (FA) en 2026.",
    },
  },
  compromis: {
    partidoId: "compromis",
    siglas: "Compromís",
    nombre: "Coalició Compromís",
    color: "#F15722",
    ordenHemiciclo: 7,
    relacion2026: {
      tipo: "rebranding",
      agrupaciones2026: ["77"],
      etiquetaCorta: "Hoy: Compromís",
      detalle: "Concurre en 2026 como Compromís: Front Valencià (COMPROMIS-EUPV-PODEM-ERPV).",
    },
  },
  amaiur: {
    partidoId: "amaiur",
    siglas: "AMAIUR",
    nombre: "Amaiur",
    color: "#008C99",
    ordenHemiciclo: 8,
    relacion2026: {
      tipo: "rebranding",
      agrupaciones2026: ["133"],
      etiquetaCorta: "Hoy: EH Bildu",
      detalle: "Coalición predecesora de EH Bildu en las generales de 2011.",
    },
  },
  bildu: {
    partidoId: "bildu",
    siglas: "EH Bildu",
    nombre: "Euskal Herria Bildu",
    color: "#8CB500",
    ordenHemiciclo: 9,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["133"],
      etiquetaCorta: "Hoy: EH Bildu",
    },
  },
  erc: {
    partidoId: "erc",
    siglas: "ERC",
    nombre: "Esquerra Republicana de Catalunya",
    color: "#FF4D5A",
    ordenHemiciclo: 10,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["43"],
      etiquetaCorta: "Hoy: ERC",
    },
  },
  bng: {
    partidoId: "bng",
    siglas: "BNG",
    nombre: "Bloque Nacionalista Galego",
    color: "#76B2E1",
    ordenHemiciclo: 11,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["109"],
      etiquetaCorta: "Hoy: BNG",
    },
  },
  psoe: {
    partidoId: "psoe",
    siglas: "PSOE",
    nombre: "Partido Socialista Obrero Español",
    color: "#E11318",
    ordenHemiciclo: 12,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["1"],
      etiquetaCorta: "Hoy: PSOE",
    },
  },
  "teruel-existe": {
    partidoId: "teruel-existe",
    siglas: "Teruel Existe",
    nombre: "Agrupación de Electores Teruel Existe",
    color: "#01653F",
    ordenHemiciclo: 13,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["21"],
      etiquetaCorta: "Hoy: Teruel Existe",
    },
  },
  gbai: {
    partidoId: "gbai",
    siglas: "GBAI",
    nombre: "Geroa Bai",
    color: "#FA8278",
    ordenHemiciclo: 14,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["66"],
      etiquetaCorta: "Hoy: Geroa Bai",
    },
  },
  prc: {
    partidoId: "prc",
    siglas: "PRC",
    nombre: "Partido Regionalista de Cantabria",
    color: "#C2CE0C",
    ordenHemiciclo: 15,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
      detalle: "El PRC no presenta candidatura al Congreso en 2026.",
    },
  },
  pnv: {
    partidoId: "pnv",
    siglas: "EAJ-PNV",
    nombre: "Euzko Alderdi Jeltzalea - Partido Nacionalista Vasco",
    color: "#288A59",
    ordenHemiciclo: 16,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["70"],
      etiquetaCorta: "Hoy: EAJ-PNV",
    },
  },
  cca: {
    partidoId: "cca",
    siglas: "CCa",
    nombre: "Coalición Canaria",
    color: "#E8C900",
    ordenHemiciclo: 17,
    relacion2026: {
      tipo: "rebranding",
      agrupaciones2026: ["28"],
      etiquetaCorta: "Hoy: CCa-1ºCAN",
      detalle:
        "En 2011 y 2019N concurrió en coalición con Nueva Canarias; en 2026 se presenta como CCa-1ºCAN.",
    },
  },
  ciu: {
    partidoId: "ciu",
    siglas: "CiU",
    nombre: "Convergència i Unió",
    color: "#18307B",
    ordenHemiciclo: 18,
    relacion2026: {
      tipo: "rebranding",
      agrupaciones2026: ["42"],
      etiquetaCorta: "Hoy: Junts",
      detalle: "Federación disuelta en 2015; su espacio posconvergente confluye hoy en Junts.",
    },
  },
  dl: {
    partidoId: "dl",
    siglas: "DL",
    nombre: "Democràcia i Llibertat",
    color: "#18307B",
    ordenHemiciclo: 19,
    relacion2026: {
      tipo: "rebranding",
      agrupaciones2026: ["42"],
      etiquetaCorta: "Hoy: Junts",
      detalle: "Marca electoral de CDC en 2015, antecesora directa de Junts.",
    },
  },
  cdc: {
    partidoId: "cdc",
    siglas: "CDC",
    nombre: "Convergència Democràtica de Catalunya",
    color: "#18307B",
    ordenHemiciclo: 20,
    relacion2026: {
      tipo: "rebranding",
      agrupaciones2026: ["42"],
      etiquetaCorta: "Hoy: Junts",
      detalle: "Concurrió en 2016 antes de dar paso a PDeCAT y Junts.",
    },
  },
  junts: {
    partidoId: "junts",
    siglas: "Junts",
    nombre: "Junts per Catalunya",
    color: "#00C5B3",
    ordenHemiciclo: 21,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["42"],
      etiquetaCorta: "Hoy: Junts",
    },
  },
  upyd: {
    partidoId: "upyd",
    siglas: "UPyD",
    nombre: "Unión Progreso y Democracia",
    color: "#E5007D",
    ordenHemiciclo: 22,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
      detalle: "Partido disuelto en 2020.",
    },
  },
  cs: {
    partidoId: "cs",
    siglas: "Cs",
    nombre: "Ciudadanos - Partido de la Ciudadanía",
    color: "#EB6109",
    ordenHemiciclo: 23,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
      detalle: "Ciudadanos no concurre a las elecciones generales de 2023 ni de 2026.",
    },
  },
  "na-plus": {
    partidoId: "na-plus",
    siglas: "NA+",
    nombre: "Navarra Suma",
    color: "#2A52BE",
    ordenHemiciclo: 24,
    relacion2026: {
      tipo: "alianza",
      agrupaciones2026: ["67"],
      etiquetaCorta: "Hoy: UPN-PP",
      detalle: "Coalición de UPN, PP y Cs en 2019; en 2026 UPN y PP reeditan coalición (UPN-PP).",
    },
  },
  upn: {
    partidoId: "upn",
    siglas: "UPN",
    nombre: "Unión del Pueblo Navarro",
    color: "#0C007C",
    ordenHemiciclo: 25,
    relacion2026: {
      tipo: "alianza",
      agrupaciones2026: ["67"],
      etiquetaCorta: "Hoy: UPN-PP (coalición)",
      detalle: "En 2023 concurrió en solitario; en 2026 va en coalición con el PP (UPN-PP).",
    },
  },
  fac: {
    partidoId: "fac",
    siglas: "FAC",
    nombre: "Foro Asturias",
    color: "#17375E",
    ordenHemiciclo: 26,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
      detalle: "Sin candidatura propia al Congreso en 2026.",
    },
  },
  pp: {
    partidoId: "pp",
    siglas: "PP",
    nombre: "Partido Popular",
    color: "#0556A1",
    ordenHemiciclo: 27,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["7"],
      etiquetaCorta: "Hoy: PP",
    },
  },
  vox: {
    partidoId: "vox",
    siglas: "VOX",
    nombre: "VOX",
    color: "#1EC118",
    ordenHemiciclo: 28,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["6"],
      etiquetaCorta: "Hoy: VOX",
    },
  },
  // Partidos relevantes sin escaño (>= 0,1 % en alguna convocatoria)
  pacma: {
    partidoId: "pacma",
    siglas: "PACMA",
    nombre: "Partido Animalista con el Medio Ambiente",
    color: "#8DA000",
    ordenHemiciclo: 29,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["5"],
      etiquetaCorta: "Hoy: PACMA",
    },
  },
  fo: {
    partidoId: "fo",
    siglas: "FO",
    nombre: "Frente Obrero",
    color: "#4D0C0F",
    ordenHemiciclo: 30,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["2"],
      etiquetaCorta: "Hoy: FO",
    },
  },
  "nc-bc": {
    partidoId: "nc-bc",
    siglas: "NC-bc",
    nombre: "Nueva Canarias - Bloque Canarista",
    color: "#77B82A",
    ordenHemiciclo: 31,
    relacion2026: {
      tipo: "alianza",
      agrupaciones2026: ["30"],
      etiquetaCorta: "Hoy: UPC",
      detalle: "En 2026 concurre en Unidad del Pueblo Canario junto a Podemos, IU y Sumar.",
    },
  },
  pdecat: {
    partidoId: "pdecat",
    siglas: "PDeCAT-E-CiU",
    nombre: "Partit Demòcrata Europeu Català - Espai CiU",
    color: "#00599D",
    ordenHemiciclo: 32,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
    },
  },
  equo: {
    partidoId: "equo",
    siglas: "EQUO",
    nombre: "Equo",
    color: "#3AAA35",
    ordenHemiciclo: 33,
    relacion2026: {
      tipo: "alianza",
      agrupaciones2026: ["13"],
      etiquetaCorta: "Hoy: FA",
    },
  },
  "front-republica": {
    partidoId: "front-republica",
    siglas: "Front Republicà",
    nombre: "Front Republicà",
    color: "#FFCE00",
    ordenHemiciclo: 34,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
    },
  },
  "escanos-en-blanco": {
    partidoId: "escanos-en-blanco",
    siglas: "EB",
    nombre: "Escaños en Blanco",
    color: "#694821",
    ordenHemiciclo: 35,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["10"],
      etiquetaCorta: "Hoy: Escaños en Blanco",
    },
  },
  "recortes-cero": {
    partidoId: "recortes-cero",
    siglas: "Recortes Cero",
    nombre: "Recortes Cero - Grupo Verde",
    color: "#007A3D",
    ordenHemiciclo: 36,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
    },
  },
  "pum-j": {
    partidoId: "pum-j",
    siglas: "PUM+J",
    nombre: "Por un Mundo más Justo",
    color: "#C47D4E",
    ordenHemiciclo: 37,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["9"],
      etiquetaCorta: "Hoy: Mundo+Justo",
    },
  },
  pa: {
    partidoId: "pa",
    siglas: "PA",
    nombre: "Partido Andalucista",
    color: "#008542",
    ordenHemiciclo: 38,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
    },
  },
  pxc: {
    partidoId: "pxc",
    siglas: "PxC",
    nombre: "Plataforma per Catalunya",
    color: "#1B365D",
    ordenHemiciclo: 39,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
    },
  },
  "unio-cat": {
    partidoId: "unio-cat",
    siglas: "unio.cat",
    nombre: "Unió Democràtica de Catalunya",
    color: "#004E9E",
    ordenHemiciclo: 40,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
    },
  },
  nos: {
    partidoId: "nos",
    siglas: "NÓS",
    nombre: "NÓS - Candidatura Galega (BNG)",
    color: "#76B2E1",
    ordenHemiciclo: 41,
    relacion2026: {
      tipo: "rebranding",
      agrupaciones2026: ["109"],
      etiquetaCorta: "Hoy: BNG",
      detalle: "Coalición liderada por el BNG en las generales de 2015.",
    },
  },
  "mes-balears": {
    partidoId: "mes-balears",
    siglas: "MÉS",
    nombre: "MÉS per Mallorca / PSM-IV-ExM",
    color: "#A5CE00",
    ordenHemiciclo: 42,
    relacion2026: {
      tipo: "alianza",
      agrupaciones2026: ["13"],
      etiquetaCorta: "Hoy: FA",
    },
  },
  pcpe: {
    partidoId: "pcpe",
    siglas: "PCPE",
    nombre: "Partido Comunista de los Pueblos de España",
    color: "#A61C1C",
    ordenHemiciclo: 43,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
    },
  },
  "ax-si": {
    partidoId: "ax-si",
    siglas: "AxSí",
    nombre: "Andalucía por Sí",
    color: "#009A44",
    ordenHemiciclo: 44,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
    },
  },
  actua: {
    partidoId: "actua",
    siglas: "PACT",
    nombre: "Actúa",
    color: "#00A79D",
    ordenHemiciclo: 45,
    relacion2026: {
      tipo: "sin_equivalente",
      agrupaciones2026: [],
      etiquetaCorta: "Sin candidatura en 2026",
    },
  },
  "espana-vaciada": {
    partidoId: "espana-vaciada",
    siglas: "EV",
    nombre: "España Vaciada",
    color: "#01653F",
    ordenHemiciclo: 46,
    relacion2026: {
      tipo: "alianza",
      agrupaciones2026: ["21"],
      etiquetaCorta: "Hoy: Teruel Existe",
    },
  },
  "bng-2016": {
    partidoId: "bng-2016",
    siglas: "BNG-NÓS",
    nombre: "BNG - NÓS Candidatura Galega",
    color: "#76B2E1",
    ordenHemiciclo: 11,
    relacion2026: {
      tipo: "continuidad",
      agrupaciones2026: ["109"],
      etiquetaCorta: "Hoy: BNG",
    },
  },
};

/**
 * Mapeo explícito de agrupaciones `07-23` (catálogo oficial 29N) a nuestro `partidoId`.
 */
const MAP_07_23 = {
  5: "pp",
  2: "psoe",
  6: "vox",
  10: "sumar",
  50: "erc",
  57: "junts",
  71: "bildu",
  75: "pnv",
  65: "bng",
  31: "cca",
  74: "upn",
  7: "pacma",
  53: "cup",
  1: "fo",
  32: "nc-bc",
  55: "pdecat",
  9: "recortes-cero",
  3: "pum-j",
};

/**
 * Normaliza una candidatura de Infoelectoral (`0302AAMM.DAT`) a nuestro `partidoId` estable.
 * Usa reglas declarativas basadas en `convocatoriaId`, `codNac`, `siglas` y `denominacion`.
 */
function resolveInfoelectoralPartidoId(convocatoriaId, siglasRaw, denomRaw) {
  const s = siglasRaw.trim().toUpperCase();
  const d = denomRaw.trim().toUpperCase();

  // Grandes partidos estatales continuos
  if (s === "PSOE" || s === "PSC-PSOE" || d.includes("PARTIDO SOCIALISTA OBRERO ESPA"))
    return "psoe";
  if (s === "PP" || s === "PP-FORO" || s === "PP-PAR" || s === "UPN-PP") return "pp";
  if (s === "VOX") return "vox";
  if (s === "CS" || s === "C'S" || d.includes("CIUDADANOS-PARTIDO DE LA CIUDADAN")) return "cs";
  if (
    s === "UPYD" ||
    d.includes("UNIÓN PROGRESO Y DEMOCRACIA") ||
    d.includes("UNION PROGRESO Y DEMOCRACIA")
  )
    return "upyd";

  // Espacio Podemos / Unidas Podemos / IU / Más País / Compromís
  if (convocatoriaId === "12-15") {
    if (
      s === "PODEMOS" ||
      s === "EN COMÚ" ||
      s.startsWith("PODEMOS-COM") ||
      s.startsWith("PODEMOS-EN") ||
      d.includes("EN COMÚ PODEM") ||
      d.includes("EN MAREA") ||
      d.includes("ÉS EL MOMENT")
    ) {
      return "podemos";
    }
    if (s.startsWith("IU-") || d.includes("IZQUIERDA UNIDA")) return "iu";
  }

  if (convocatoriaId === "06-16" || convocatoriaId === "04-19" || convocatoriaId === "11-19") {
    if (
      s.startsWith("PODEMOS-IU") ||
      s.startsWith("PODEMOS-EU") ||
      s.startsWith("PODEMOS-COM") ||
      s.startsWith("PODEMOS-EN MAREA") ||
      s === "ECP" ||
      s.startsWith("ECP-GUANYEM") ||
      d.includes("UNIDAS PODEMOS") ||
      d.includes("UNIDOS PODEMOS") ||
      d.includes("EN COMÚ PODEM") ||
      d.includes("A LA VALENCIANA") ||
      d.includes("EN MAREA")
    ) {
      return "up";
    }
  }

  if (s.startsWith("IU-LV") || s.startsWith("IU-UPEC") || s === "IU") return "iu";
  if (s.startsWith("MÁS PAÍS") || s.startsWith("MAS PAIS") || d.includes("MÁS PAÍS"))
    return "mas-pais";
  if (
    s.startsWith("MÉS COMPROM") ||
    s.startsWith("COMPROMÍS") ||
    s.startsWith("COMPROMIS") ||
    d.includes("COMPROMÍS")
  ) {
    return "compromis";
  }

  // Espacio catalán, vasco, gallego, navarro, canario, cántabro, aragonés, asturiano
  if (s.startsWith("ERC") || s === "ESQUERRA" || d.includes("ESQUERRA REPUBLICANA")) return "erc";
  if (s.startsWith("JXCAT") || d.includes("JUNTS PER CATALUNYA")) return "junts";
  if (s === "CIU" || d.includes("CONVERGÈNCIA I UNIÓ")) return "ciu";
  if (s === "DL" || d.includes("DEMOCRÀCIA I LLIBERTAT")) return "dl";
  if (s === "CDC" || d.includes("CONVERGÈNCIA DEMOCRÀTICA DE CATALUNYA")) return "cdc";
  if (s === "AMAIUR") return "amaiur";
  if (s.includes("BILDU") || d.includes("EUSKAL HERRIA BILDU")) return "bildu";
  if (s === "EAJ-PNV" || d.includes("PARTIDO NACIONALISTA VASCO")) return "pnv";
  if (s === "BNG" || s.startsWith("BNG-") || d.includes("BLOQUE NACIONALISTA GALEGO")) return "bng";
  if (
    s === "NÓS" ||
    s === "NOS" ||
    d.includes("NÓS-CANDIDATURA GALEGA") ||
    d.includes("NÓS - CANDIDATURA GALEGA")
  )
    return "nos";
  if (s === "NA+" || d.includes("NAVARRA SUMA")) return "na-plus";
  if (
    s.startsWith("CCA") ||
    s.startsWith("CC-NC") ||
    d.includes("COALICIÓN CANARIA") ||
    d.includes("COALICION CANARIA")
  )
    return "cca";
  if (s === "CUP-PR" || d.includes("CANDIDATURA D'UNITAT POPULAR")) return "cup";
  if (s === "PRC" || d.includes("PARTIDO REGIONALISTA DE CANTABRIA")) return "prc";
  if (s.includes("TERUEL EXI") || d.includes("TERUEL EXISTE")) return "teruel-existe";
  if (s === "GBAI" || d.includes("GEROA BAI")) return "gbai";
  if (s === "FAC" || d.includes("FORO DE CIUDADANOS")) return "fac";

  // Partidos relevantes sin escaño
  if (s === "PACMA" || d.includes("PARTIDO ANIMALISTA")) return "pacma";
  if (s === "EQUO") return "equo";
  if (s.startsWith("FRONT REPUB") || d.includes("POBLE LLIURE - SOM ALTERNATIVA"))
    return "front-republica";
  if (s === "EB" || s === "ESCAÑOS EN BLANCO" || d.includes("ESCAÑOS EN BLANCO"))
    return "escanos-en-blanco";
  if (s.startsWith("RECORTES CERO") || d.includes("RECORTES CERO")) return "recortes-cero";
  if (s === "PUM+J" || d.includes("POR UN MUNDO MÁS JUSTO") || d.includes("POR UN MUNDO MAS JUSTO"))
    return "pum-j";
  if (s === "PA" || d.includes("PARTIDO ANDALUCISTA")) return "pa";
  if (s === "PXC" || d.includes("PLATAFORMA PER CATALUNYA")) return "pxc";
  if (s === "UNIO.CAT" || d.includes("UNIÓ DEMOCRÀTICA DE CATALUNYA")) return "unio-cat";
  if (
    s.startsWith("PSM-IV") ||
    s.startsWith("MÉS") ||
    s.startsWith("ARA-MÉS") ||
    s.startsWith("ARA-MES") ||
    d.includes("MÉS PER MALLORCA")
  )
    return "mes-balears";
  if (s === "PCPE" || s === "P.C.P.E.") return "pcpe";
  if (s === "NCA" || s === "NC-BC" || d.includes("NUEVA CANARIAS")) return "nc-bc";
  if (s === "AXSÍ" || s === "AXSI" || d.includes("ANDALUCÍA POR SÍ")) return "ax-si";
  if (s === "PACT" || d === "ACTÚA") return "actua";

  // Fallback limpio determinista
  return (
    "otros-" +
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
  );
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      i++;
    }
  }
  return args;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Reparto D'Hondt puro (LOREG art. 163), equivalente a `src/lib/electoral/dhondt.ts`.
 */
function repartoDHondt(candidaturas, escanos, votosValidos, umbral = UMBRAL_CONGRESO) {
  const resultado = {};
  for (const c of candidaturas) resultado[c.id] = 0;
  const minimo = umbral * votosValidos;
  const enReparto = candidaturas
    .map((c, orden) => ({ ...c, orden }))
    .filter((c) => c.votos > 0 && c.votos >= minimo);

  if (enReparto.length === 0 || escanos <= 0) return resultado;

  for (let n = 0; n < escanos; n++) {
    let mejor = enReparto[0];
    let mejorCociente = mejor.votos / (resultado[mejor.id] + 1);
    for (let i = 1; i < enReparto.length; i++) {
      const c = enReparto[i];
      const cociente = c.votos / (resultado[c.id] + 1);
      if (
        cociente > mejorCociente ||
        (cociente === mejorCociente &&
          (c.votos > mejor.votos || (c.votos === mejor.votos && c.orden < mejor.orden)))
      ) {
        mejor = c;
        mejorCociente = cociente;
      }
    }
    resultado[mejor.id] += 1;
  }
  return resultado;
}

/**
 * Carga la tabla oficial de 52 circunscripciones (`codigo` INE 2 dígitos → `ambitoId`, `nombre`).
 */
function loadProvinceDirectory() {
  const raw = JSON.parse(readFileSync(SAMPLE_SCOPE_PATH, "utf8"));
  const byCodigo = new Map();
  for (const item of raw.mapa ?? []) {
    const codigo = String(item.codigo ?? "").padStart(2, "0");
    byCodigo.set(codigo, {
      ambitoId: item.id.scopeId,
      codigo,
      nombre: item.nombre,
    });
  }
  if (byCodigo.size !== 52) {
    throw new Error(`Esperadas 52 provincias en muestra 29N, encontradas ${byCodigo.size}.`);
  }
  return byCodigo;
}

/**
 * Descarga (si faltan) los ficheros `.DAT` oficiales para `02AAAAMM_MUNI`.
 */
async function ensureDatFiles(yyyymm, offline) {
  const dirName = `02${yyyymm}_MUNI`;
  const dir = path.join(RAW_DIR, dirName);
  const yy = yyyymm.slice(2);
  const paths = {};

  mkdirSync(dir, { recursive: true });

  for (const prefix of DAT_PREFIXES) {
    const file = `${prefix}02${yy}.DAT`;
    const dest = path.join(dir, file);
    paths[prefix] = dest;
    if (existsSync(dest) && readFileSync(dest).length > 0) continue;

    if (offline) {
      throw new Error(`Modo --offline activo pero falta el fichero ${dest}.`);
    }

    const url = `${MIRROR_BASE}/${dirName}/${file}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`No se pudo descargar ${url} (HTTP ${res.status}).`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(dest, buf);
  }
  return paths;
}

/**
 * Parsea `0302AAMM.DAT` (catálogo de candidaturas).
 */
function parseDat03(filePath, convocatoriaId) {
  const lines = readFileSync(filePath, "latin1").split(/\r?\n/).filter(Boolean);
  const raw = new Map();
  for (const line of lines) {
    const cod = line.slice(8, 14).trim();
    const siglas = line.slice(14, 64).trim();
    const denom = line.slice(64, 214).trim();
    const codNac = line.slice(226, 232).trim() || cod;
    raw.set(cod, { cod, siglas, denom, codNac });
  }

  // Resolvemos partidoId usando primero el registro nacional (`codNac`) para garantizar
  // coherencia territorial (p. ej. PSC -> PSOE, UPN-PP 2011-2016 -> PP), con fallback al propio.
  const byCod = new Map();
  for (const [cod, info] of raw.entries()) {
    const nac = raw.get(info.codNac) ?? info;
    const partidoId = resolveInfoelectoralPartidoId(convocatoriaId, nac.siglas, nac.denom);
    byCod.set(cod, { ...info, partidoId });
  }
  return byCod;
}

/**
 * Parsea `0702AAMM.DAT` (totales nacional y provinciales).
 */
function parseDat07(filePath) {
  const lines = readFileSync(filePath, "latin1").split(/\r?\n/).filter(Boolean);
  let nacional = null;
  const provincias = new Map();

  for (const line of lines) {
    const ccaa = line.slice(9, 11).trim();
    const prov = line.slice(11, 13).trim();
    const dist = line.slice(13, 14).trim();
    if (dist !== "9") continue;

    const record = {
      ccaa,
      prov,
      nombre: line.slice(14, 64).trim(),
      mesas: Number(line.slice(72, 77)),
      censo: Number(line.slice(85, 93)),
      votosBlancos: Number(line.slice(125, 133)),
      votosNulos: Number(line.slice(133, 141)),
      votosCandidaturas: Number(line.slice(141, 149)),
      escanos: Number(line.slice(149, 155)),
    };

    if (ccaa === "99" && prov === "99") {
      nacional = record;
    } else if (prov !== "99") {
      provincias.set(prov, record);
    }
  }

  if (!nacional || provincias.size !== 52) {
    throw new Error(
      `07 inválido en ${filePath}: nacional=${Boolean(nacional)}, provincias=${provincias.size}.`,
    );
  }
  return { nacional, provincias };
}

/**
 * Parsea `0802AAMM.DAT` (votos y escaños por candidatura en nacional y provincias).
 */
function parseDat08(filePath, candMap) {
  const lines = readFileSync(filePath, "latin1").split(/\r?\n/).filter(Boolean);
  const nacional = new Map();
  const provincias = new Map();

  for (const line of lines) {
    const ccaa = line.slice(9, 11).trim();
    const prov = line.slice(11, 13).trim();
    const dist = line.slice(13, 14).trim();
    if (dist !== "9") continue;

    const cod = line.slice(14, 20).trim();
    const votos = Number(line.slice(20, 28));
    const escanos = Number(line.slice(28, 33));
    const cand = candMap.get(cod);
    if (!cand) continue;
    const partidoId = cand.partidoId;

    if (ccaa === "99" && prov === "99") {
      const prev = nacional.get(partidoId) ?? { votos: 0, escanos: 0 };
      prev.votos += votos;
      prev.escanos += escanos;
      nacional.set(partidoId, prev);
    } else if (prov !== "99") {
      let provMap = provincias.get(prov);
      if (!provMap) {
        provMap = new Map();
        provincias.set(prov, provMap);
      }
      const prev = provMap.get(partidoId) ?? { votos: 0, escanos: 0 };
      prev.votos += votos;
      prev.escanos += escanos;
      provMap.set(partidoId, prev);
    }
  }

  return { nacional, provincias };
}

/**
 * Reconstruye la serie de evolución intranoche a partir de los votos reales municipales (`05` + `06`),
 * ordenando los municipios por tamaño de escrutinio (menos mesas primero → capitales al final, con
 * retraso de 1 hora en Canarias `35` y `38`) y aplicando D'Hondt por provincia en cortes del 5 % al 100 %.
 * El corte del 100 % incorpora los totales definitivos (incluido CERA) para cuadrar exactamente los 350 escaños.
 */
function buildMunicipalEvolution(
  dat05Path,
  dat06Path,
  candMap,
  provTotals07,
  officialSeatsByParty,
) {
  return evolucionDesdeMunicipios(
    leerMunicipiosDat(dat05Path, dat06Path, candMap),
    provTotals07,
    officialSeatsByParty,
    NOTA_EVOLUCION_DAT,
  );
}

const NOTA_EVOLUCION_DAT =
  "Serie reconstruida con los votos reales de los municipios oficiales (Ministerio del Interior) ordenados por tamaño de escrutinio (municipios pequeños primero, capitales al final y retraso horario de Canarias) aplicando D'Hondt por provincia. El cierre al 100 % coincide exactamente con el resultado oficial definitivo.";

/**
 * Municipios (total municipal) con sus votos por partido desde `05` + `06`.
 * Cada municipio: `{ key, prov, muni, mesas, censo, blancos, candVotos, votosPorPartido }`.
 */
function leerMunicipiosDat(dat05Path, dat06Path, candMap) {
  // 1. Leer municipios desde 05 (solo total municipal cod_distrito === "99")
  const lines05 = readFileSync(dat05Path, "latin1").split(/\r?\n/).filter(Boolean);
  const municipios = new Map();

  for (const line of lines05) {
    const dist = line.slice(16, 18).trim();
    if (dist !== "99") continue;
    const prov = line.slice(11, 13).trim();
    const muni = line.slice(13, 16).trim();
    const key = `${prov}-${muni}`;
    const mesas = Math.max(1, Number(line.slice(136, 141)));
    const censo = Number(line.slice(149, 157));
    const blancos = Number(line.slice(189, 197));
    const candVotos = Number(line.slice(205, 213));
    municipios.set(key, {
      key,
      prov,
      muni,
      mesas,
      censo,
      blancos,
      candVotos,
      votosPorPartido: new Map(),
    });
  }

  // 2. Leer votos por candidatura y municipio desde 06
  const lines06 = readFileSync(dat06Path, "latin1").split(/\r?\n/).filter(Boolean);
  for (const line of lines06) {
    if (line.slice(14, 16).trim() !== "99") continue;
    const prov = line.slice(9, 11).trim();
    const muni = line.slice(11, 14).trim();
    const m = municipios.get(`${prov}-${muni}`);
    if (!m) continue;
    const cod = line.slice(16, 22).trim();
    const votos = Number(line.slice(22, 30));
    if (votos <= 0) continue;
    const cand = candMap.get(cod);
    if (!cand) continue;
    m.votosPorPartido.set(cand.partidoId, (m.votosPorPartido.get(cand.partidoId) ?? 0) + votos);
  }
  return [...municipios.values()];
}

/**
 * Serie de evolución a partir de municipios ya leídos (de los `.DAT` o de la API del 29N).
 * `provTotals07` es un `Map` código de provincia → `{ escanos }`.
 */
function evolucionDesdeMunicipios(
  municipios,
  provTotals07,
  officialSeatsByParty,
  notaMetodologica,
) {
  const totalCensoMuni = municipios.reduce((s, m) => s + m.censo, 0);

  // 3. Ordenar municipios según dinámica real del recuento en España:
  //    - Municipios con menos mesas cierran y transmiten antes (log1p(mesas)).
  //    - Canarias (provincias 35 y 38) cierra 1 hora más tarde -> desplazamiento hacia la segunda mitad.
  //    - Desempate determinista por código de provincia y municipio (reproducible 100 %).
  const ordered = municipios.map((m) => {
    const canariasDelay = CANARIAS_PROVS.has(m.prov) ? 3.2 : 0;
    // Pequeña dispersión determinista por municipio para que no entren todos los de 1 mesa en bloque por provincia
    const hash = ((Number(m.prov) * 131 + Number(m.muni) * 37) % 100) / 1000;
    const score = Math.log1p(m.mesas) + canariasDelay + hash;
    return { ...m, score };
  });
  ordered.sort((a, b) => a.score - b.score || a.key.localeCompare(b.key));

  // 4. Recorrer municipios acumulando por provincia y emitir snapshots cada 5 % (5..95 %) + 100 % oficial
  const targets = [];
  for (let p = 5; p <= 95; p += 5) targets.push(p);

  const accByProv = new Map();
  for (const prov of provTotals07.keys()) {
    accByProv.set(prov, { validos: 0, votos: new Map() });
  }

  let accCenso = 0;
  let nextIdx = 0;
  const puntosRaw = [];

  function computeCurrentSeats() {
    const total = {};
    for (const [prov, info07] of provTotals07.entries()) {
      const acc = accByProv.get(prov);
      if (!acc || acc.validos <= 0) continue;
      const candidaturas = [...acc.votos.entries()].map(([id, votos]) => ({ id, votos }));
      const reparto = repartoDHondt(candidaturas, info07.escanos, acc.validos);
      for (const [id, esc] of Object.entries(reparto)) {
        if (esc > 0) total[id] = (total[id] ?? 0) + esc;
      }
    }
    return total;
  }

  for (const m of ordered) {
    const acc = accByProv.get(m.prov);
    if (acc) {
      acc.validos += m.blancos + m.candVotos;
      for (const [pid, votos] of m.votosPorPartido.entries()) {
        acc.votos.set(pid, (acc.votos.get(pid) ?? 0) + votos);
      }
    }
    accCenso += m.censo;
    const pct = totalCensoMuni > 0 ? (accCenso / totalCensoMuni) * 100 : 0;

    while (nextIdx < targets.length && pct >= targets[nextIdx]) {
      puntosRaw.push({
        porcEscrutado: targets[nextIdx],
        escanos: computeCurrentSeats(),
      });
      nextIdx++;
    }
  }

  // Último punto (100 %): coincide exactamente con el escrutinio definitivo (350 escaños)
  const finalEscanos = {};
  for (const [pid, esc] of Object.entries(officialSeatsByParty)) {
    if (esc > 0) finalEscanos[pid] = esc;
  }
  puntosRaw.push({
    porcEscrutado: 100,
    escanos: finalEscanos,
  });

  // Incluir en cada punto todos los partidos que obtuvieron >=1 escaño en algún punto (0 si aún no tenían)
  const activeParties = new Set();
  for (const pt of puntosRaw) {
    for (const pid of Object.keys(pt.escanos)) activeParties.add(pid);
  }
  const orderedActive = [...activeParties].sort(
    (a, b) => (finalEscanos[b] ?? 0) - (finalEscanos[a] ?? 0) || a.localeCompare(b),
  );

  const puntos = puntosRaw.map((pt) => {
    const escanos = {};
    for (const pid of orderedActive) {
      escanos[pid] = pt.escanos[pid] ?? 0;
    }
    return { porcEscrutado: pt.porcEscrutado, escanos };
  });

  return {
    origen: "reconstruida_municipal",
    notaMetodologica,
    puntos,
  };
}

/**
 * Construye una convocatoria desde los `.DAT` oficiales de Infoelectoral.
 */
async function buildFromInfoelectoral(meta, provinceDir, offline) {
  const paths = await ensureDatFiles(meta.yyyymm, offline);
  const candMap = parseDat03(paths["03"], meta.id);
  const { nacional: nac07, provincias: prov07 } = parseDat07(paths["07"]);
  const { nacional: nac08, provincias: prov08 } = parseDat08(paths["08"], candMap);

  const votosValidos = nac07.votosCandidaturas + nac07.votosBlancos;
  const votantes = votosValidos + nac07.votosNulos;
  const abstencion = Math.max(0, nac07.censo - votantes);
  const participacion = nac07.censo > 0 ? round2((votantes / nac07.censo) * 100) : 0;

  const partidosAll = [...nac08.entries()]
    .map(([partidoId, data]) => ({
      partidoId,
      votos: data.votos,
      porcentaje: votosValidos > 0 ? round2((data.votos / votosValidos) * 100) : 0,
      escanos: data.escanos,
    }))
    .sort((a, b) => b.escanos - a.escanos || b.votos - a.votos);

  const partidos = partidosAll.filter((p) => p.escanos > 0 || p.porcentaje >= MIN_PCT_SIN_ESCANOS);

  const totalEscanosNac = partidos.reduce((s, p) => s + p.escanos, 0);
  if (totalEscanosNac !== 350) {
    throw new Error(`${meta.id}: escaños nacionales = ${totalEscanosNac} (esperados 350).`);
  }

  // Circunscripciones + validación D'Hondt sobre votos definitivos
  const circunscripciones = [];
  let sumEscanosProv = 0;

  for (const [codigo, dirInfo] of [...provinceDir.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const info07 = prov07.get(codigo);
    const votosMap = prov08.get(codigo);
    if (!info07 || !votosMap) {
      throw new Error(`${meta.id}: falta provincia ${codigo} (${dirInfo.nombre}) en 07/08.`);
    }

    const provVotosValidos = info07.votosCandidaturas + info07.votosBlancos;
    const provVotantes = provVotosValidos + info07.votosNulos;
    const provParticipacion = info07.censo > 0 ? round2((provVotantes / info07.censo) * 100) : 0;

    const escanos = {};
    let ganador = "";
    let maxVotos = -1;
    const provPartidosAll = [];
    for (const [pid, data] of votosMap.entries()) {
      if (data.escanos > 0) {
        escanos[pid] = data.escanos;
        sumEscanosProv += data.escanos;
      }
      if (data.votos > maxVotos) {
        maxVotos = data.votos;
        ganador = pid;
      }
      provPartidosAll.push({
        partidoId: pid,
        votos: data.votos,
        porcentaje: provVotosValidos > 0 ? round2((data.votos / provVotosValidos) * 100) : 0,
        escanos: data.escanos,
      });
    }

    const provPartidos = provPartidosAll
      .sort((a, b) => b.escanos - a.escanos || b.votos - a.votos)
      .filter(
        (p) =>
          p.escanos > 0 ||
          p.partidoId === ganador ||
          (p.porcentaje >= 1 && Boolean(LINAJES_BASE[p.partidoId])),
      );

    circunscripciones.push({
      ambitoId: dirInfo.ambitoId,
      codigo,
      nombre: dirInfo.nombre,
      escanosEnJuego: info07.escanos,
      participacion: provParticipacion,
      votosValidos: provVotosValidos,
      escanos,
      ganador,
      partidos: provPartidos,
    });
  }

  if (circunscripciones.length !== 52 || sumEscanosProv !== 350) {
    throw new Error(
      `${meta.id}: circunscripciones=${circunscripciones.length}, escaños provinciales=${sumEscanosProv}.`,
    );
  }

  const officialSeatsByParty = {};
  for (const p of partidos) {
    if (p.escanos > 0) officialSeatsByParty[p.partidoId] = p.escanos;
  }

  const evolucion = buildMunicipalEvolution(
    paths["05"],
    paths["06"],
    candMap,
    prov07,
    officialSeatsByParty,
  );

  return {
    id: meta.id,
    fecha: meta.fecha,
    titulo: meta.titulo,
    fuente: "Ministerio del Interior",
    totalEscanos: 350,
    totales: {
      censo: nac07.censo,
      mesas: nac07.mesas,
      votosValidos,
      votosBlancos: nac07.votosBlancos,
      votosNulos: nac07.votosNulos,
      votosCandidaturas: nac07.votosCandidaturas,
      abstencion,
      participacion,
    },
    partidos,
    circunscripciones,
    evolucion,
    anterior: meta.anterior,
  };
}

const API_29N_BASE = "https://resultados.29neleccionesgenerales.es";
const API_29N_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";
const API_RAW_DIR = path.join(ROOT, "data", "raw", "api-29n", "07-23-municipios");

/**
 * Municipios de 23J con sus votos por partido, leídos del detalle de cada provincia en la API
 * oficial del 29N (`getScopeData/<provincia>/…/90`, campo `escrutinioAnt`). Guarda las respuestas
 * en `data/raw/api-29n/07-23-municipios/` para poder regenerar con `--offline`.
 * Devuelve `null` si falta alguna provincia (y entonces no hay serie).
 */
async function municipiosApi0723(circunscripciones, offline, votosPorPartidoDe) {
  mkdirSync(API_RAW_DIR, { recursive: true });
  const municipios = [];
  for (const c of circunscripciones) {
    const dest = path.join(API_RAW_DIR, `${c.codigo}.json`);
    if (!existsSync(dest)) {
      if (offline) {
        console.warn(`07-23: sin serie de escrutinio (modo --offline y falta ${dest}).`);
        return null;
      }
      const url = `${API_29N_BASE}/backend-difu/scope/data/getScopeData/${c.ambitoId}/1/2/1/1/90`;
      const res = await fetch(url, { headers: { "User-Agent": API_29N_USER_AGENT } });
      if (!res.ok) {
        console.warn(`07-23: sin serie de escrutinio (${url} respondió HTTP ${res.status}).`);
        return null;
      }
      writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
    }
    const raw = JSON.parse(readFileSync(dest, "utf8"));
    for (const m of raw.mapa ?? []) {
      const ant = m.escrutinioAnt?.find((e) => e.convocatoria === "07-23") ?? m.escrutinioAnt?.[0];
      if (!ant) continue;
      const codigo = String(m.codigo);
      const validos = Number(ant.votosValidos?.def ?? 0);
      const blancos = Number(ant.votosBlancos?.def ?? 0);
      municipios.push({
        key: `${c.codigo}-${codigo}`,
        prov: c.codigo,
        muni: codigo.slice(-3),
        mesas: Math.max(1, Number(ant.mesasEscrutadas?.def ?? m.numMesas ?? 1)),
        censo: Number(ant.censoNocheEscrutado?.def ?? m.censoNoche ?? 0),
        blancos,
        candVotos: Math.max(0, validos - blancos),
        votosPorPartido: votosPorPartidoDe(ant.partidos),
      });
    }
  }
  return municipios;
}

/**
 * Construye `07-23` (23J 2023) desde los ficheros oficiales de la API 29N (`data/samples/29n/`).
 * Si existe `data/raw/infoelectoral/02202307_MUNI/` con los `.DAT` municipales, genera también
 * la evolución `reconstruida_municipal`; si no, la reconstruye con los municipios de 2023 de la API
 * del 29N (HI-08) y solo marca `no_disponible` si tampoco puede bajarlos.
 */
async function build0723(meta, offline) {
  const rawScope = JSON.parse(readFileSync(SAMPLE_SCOPE_PATH, "utf8"));
  const rawPartidos = JSON.parse(readFileSync(SAMPLE_PARTIDOS_PATH, "utf8"));

  const eleccion = rawPartidos.elecciones.find((e) => e.eleccion === 2);
  const bloque = eleccion?.convocatoria?.["07-23"]?.partidos ?? {};
  const porCodigo = {};
  for (const [codigo, info] of Object.entries(bloque)) {
    porCodigo[codigo] = {
      agrupacion: info.agrupacion,
      siglas: info.siglas,
      nombre: info.nombre,
    };
  }

  function mapAgrupacion0723(agrupacion) {
    const mapped = MAP_07_23[agrupacion];
    if (mapped) return mapped;
    const info = Object.values(porCodigo).find((p) => p.agrupacion === agrupacion);
    const sig = info?.siglas ?? agrupacion;
    return resolveInfoelectoralPartidoId("07-23", sig, info?.nombre ?? sig);
  }

  function normalize0723Block(rawBlock) {
    const votosValidos = Number(rawBlock.votosValidos?.def ?? 0);
    const votosBlancos = Number(rawBlock.votosBlancos?.def ?? 0);
    const votosNulos = Number(rawBlock.votosNulos?.def ?? 0);
    const abstencion = Number(rawBlock.abstencion?.def ?? 0);
    const participacion = round2(Number(rawBlock.participacion?.def ?? 0));
    const votosCandidaturas = Math.max(0, votosValidos - votosBlancos);
    const censo = votosValidos + votosNulos + abstencion;

    const grouped = new Map();
    for (const p of rawBlock.partidos ?? []) {
      const cod = String(p.codigo);
      const agr = porCodigo[cod]?.agrupacion ?? cod;
      const pid = mapAgrupacion0723(agr);
      const votos = Number(p.votos?.def ?? 0);
      const escanos = Number(p.cargos?.def ?? 0);
      const prev = grouped.get(pid) ?? { votos: 0, escanos: 0 };
      prev.votos += votos;
      prev.escanos += escanos;
      grouped.set(pid, prev);
    }

    const partidos = [...grouped.entries()]
      .map(([partidoId, data]) => ({
        partidoId,
        votos: data.votos,
        porcentaje: votosValidos > 0 ? round2((data.votos / votosValidos) * 100) : 0,
        escanos: data.escanos,
      }))
      .sort((a, b) => b.escanos - a.escanos || b.votos - a.votos);

    return {
      totales: {
        censo,
        votosValidos,
        votosBlancos,
        votosNulos,
        votosCandidaturas,
        abstencion,
        participacion,
      },
      partidos,
    };
  }

  const rawNacional = rawScope.scope.escrutinioAnt?.[0];
  if (!rawNacional) throw new Error("No se encontró escrutinioAnt[0] en muestra 29N.");
  const nac = normalize0723Block(rawNacional);
  const partidos = nac.partidos.filter((p) => p.escanos > 0 || p.porcentaje >= MIN_PCT_SIN_ESCANOS);

  const totalEscanosNac = partidos.reduce((s, p) => s + p.escanos, 0);
  if (totalEscanosNac !== 350) {
    throw new Error(`07-23: escaños nacionales = ${totalEscanosNac} (esperados 350).`);
  }

  const circunscripciones = [];
  let sumEscanosProv = 0;

  for (const item of rawScope.mapa ?? []) {
    const rawProv = item.escrutinioAnt?.[0] ?? item.escrutinio?.escrutinioAnt?.[0];
    if (!rawProv) throw new Error(`07-23: falta escrutinioAnt en ${item.nombre}.`);
    const norm = normalize0723Block(rawProv);
    const escanos = {};
    let escanosEnJuego = 0;
    for (const p of norm.partidos) {
      if (p.escanos > 0) {
        escanos[p.partidoId] = p.escanos;
        escanosEnJuego += p.escanos;
      }
    }
    sumEscanosProv += escanosEnJuego;
    const ganador = norm.partidos.reduce((best, cur) =>
      cur.votos > best.votos ? cur : best,
    ).partidoId;

    const provPartidos = norm.partidos.filter(
      (p) =>
        p.escanos > 0 ||
        p.partidoId === ganador ||
        (p.porcentaje >= 1 && Boolean(LINAJES_BASE[p.partidoId])),
    );

    circunscripciones.push({
      ambitoId: item.id.scopeId,
      codigo: String(item.codigo ?? "").padStart(2, "0"),
      nombre: item.nombre,
      escanosEnJuego,
      participacion: norm.totales.participacion,
      votosValidos: norm.totales.votosValidos,
      escanos,
      ganador,
      partidos: provPartidos,
    });
  }

  circunscripciones.sort((a, b) => a.codigo.localeCompare(b.codigo));

  if (circunscripciones.length !== 52 || sumEscanosProv !== 350) {
    throw new Error(
      `07-23: circunscripciones=${circunscripciones.length}, escaños provinciales=${sumEscanosProv}.`,
    );
  }

  // Comprobar si existen los .DAT municipales locales de 23J (`data/raw/infoelectoral/02202307_MUNI/`)
  const raw23Dir = path.join(RAW_DIR, "02202307_MUNI");
  const dat03 = path.join(raw23Dir, "03022307.DAT");
  const dat05 = path.join(raw23Dir, "05022307.DAT");
  const dat06 = path.join(raw23Dir, "06022307.DAT");
  const dat07 = path.join(raw23Dir, "07022307.DAT");

  let evolucion = {
    origen: "no_disponible",
    notaMetodologica:
      "Infoelectoral solo publica los resultados definitivos al 100 % y el fichero municipal de 23J (02202307_MUNI.zip) requiere descarga manual por protección Cloudflare.",
    puntos: [],
  };

  const officialSeatsByParty = {};
  for (const p of partidos) {
    if (p.escanos > 0) officialSeatsByParty[p.partidoId] = p.escanos;
  }

  if (existsSync(dat03) && existsSync(dat05) && existsSync(dat06) && existsSync(dat07)) {
    const candMap = parseDat03(dat03, "07-23");
    const { provincias: prov07 } = parseDat07(dat07);
    evolucion = buildMunicipalEvolution(dat05, dat06, candMap, prov07, officialSeatsByParty);
  } else {
    // HI-08: sin el zip municipal, los municipios de 2023 salen de la API oficial del 29N
    // (`escrutinioAnt` de cada municipio en el detalle de su provincia).
    const provTotals = new Map(
      circunscripciones.map((c) => [c.codigo, { escanos: c.escanosEnJuego }]),
    );
    const municipios = await municipiosApi0723(circunscripciones, offline, (rawPartidos) => {
      const votosPorPartido = new Map();
      for (const p of rawPartidos ?? []) {
        const cod = String(p.codigo);
        const pid = mapAgrupacion0723(porCodigo[cod]?.agrupacion ?? cod);
        const votos = Number(p.votos?.def ?? 0);
        if (votos > 0) votosPorPartido.set(pid, (votosPorPartido.get(pid) ?? 0) + votos);
      }
      return votosPorPartido;
    });
    if (municipios) {
      evolucion = evolucionDesdeMunicipios(
        municipios,
        provTotals,
        officialSeatsByParty,
        "Serie reconstruida con los votos reales de 2023 de cada municipio (Ministerio del Interior, publicados como resultado anterior en la web oficial del 29N) ordenados por tamaño de escrutinio (municipios pequeños primero, capitales al final y retraso horario de Canarias) aplicando D'Hondt por provincia. El cierre al 100 % coincide exactamente con el resultado oficial definitivo.",
      );
    }
  }

  return {
    id: meta.id,
    fecha: meta.fecha,
    titulo: meta.titulo,
    fuente: "Ministerio del Interior",
    totalEscanos: 350,
    totales: nac.totales,
    partidos,
    circunscripciones,
    evolucion,
    anterior: meta.anterior,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const offline = Boolean(args.offline);
  const only = typeof args.only === "string" ? args.only : null;

  mkdirSync(HISTORICO_DIR, { recursive: true });
  const provinceDir = loadProvinceDirectory();

  const targets = only ? CONVOCATORIAS.filter((c) => c.id === only) : CONVOCATORIAS;

  if (targets.length === 0) {
    throw new Error(`Convocatoria desconocida: ${only}`);
  }

  const resultsById = new Map();
  const missingLinajes = new Set();

  for (const meta of targets) {
    const result =
      meta.source === "api29n"
        ? await build0723(meta, offline)
        : await buildFromInfoelectoral(meta, provinceDir, offline);

    // Verificar que todos los partidoId referenciados existan en LINAJES_BASE
    for (const p of result.partidos) {
      if (!LINAJES_BASE[p.partidoId]) missingLinajes.add(`${meta.id}:${p.partidoId}`);
    }
    for (const c of result.circunscripciones) {
      if (!LINAJES_BASE[c.ganador]) missingLinajes.add(`${meta.id}:ganador:${c.ganador}`);
      for (const pid of Object.keys(c.escanos)) {
        if (!LINAJES_BASE[pid]) missingLinajes.add(`${meta.id}:circ:${pid}`);
      }
      for (const p of c.partidos) {
        if (!LINAJES_BASE[p.partidoId]) missingLinajes.add(`${meta.id}:circPartido:${p.partidoId}`);
      }
    }

    const outPath = path.join(HISTORICO_DIR, `${meta.id}.json`);
    writeFileSync(outPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
    resultsById.set(meta.id, result);
    console.log(
      `[OK] ${meta.id} (${meta.titulo}): 350 escaños, ${result.partidos.length} partidos, evolución=${result.evolucion.origen} (${result.evolucion.puntos.length} pts)`,
    );
  }

  if (missingLinajes.size > 0) {
    throw new Error(`Partidos sin entrada en LINAJES_BASE: ${[...missingLinajes].join(", ")}`);
  }

  // Escribir linajes.json (solo los partidos que aparecen en alguna convocatoria o todos los del catálogo maestro)
  const linajesOut = {
    convocatoriaReferencia: "11-26",
    partidos: LINAJES_BASE,
  };
  writeFileSync(
    path.join(HISTORICO_DIR, "linajes.json"),
    `${JSON.stringify(linajesOut, null, 2)}\n`,
    "utf8",
  );
  console.log(`[OK] linajes.json (${Object.keys(LINAJES_BASE).length} partidos)`);

  // Construir index.json ordenado de la más reciente a la más antigua
  const indexEntries = [];
  for (const meta of CONVOCATORIAS) {
    const loaded =
      resultsById.get(meta.id) ??
      (existsSync(path.join(HISTORICO_DIR, `${meta.id}.json`))
        ? JSON.parse(readFileSync(path.join(HISTORICO_DIR, `${meta.id}.json`), "utf8"))
        : null);
    if (!loaded) continue;
    indexEntries.push({
      id: meta.id,
      fecha: meta.fecha,
      etiquetaCorta: meta.etiquetaCorta,
      anio: meta.anio,
      titulo: meta.titulo,
      fichero: `${meta.id}.json`,
      origenEvolucion: loaded.evolucion.origen,
    });
  }

  writeFileSync(
    path.join(HISTORICO_DIR, "index.json"),
    `${JSON.stringify({ convocatorias: indexEntries }, null, 2)}\n`,
    "utf8",
  );
  console.log(`[OK] index.json (${indexEntries.length} convocatorias)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
