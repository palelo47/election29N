#!/usr/bin/env node
/**
 * Exporta el sistema de diseño de la app a la carpeta de un artefacto "Design System" de Claude
 * (el sustituto de Claude Design): tokens.json desde globals.css y colores.ts, el bundle de los
 * componentes reales (window.E29N), su CSS de Tailwind y el contenido de content/.
 *
 *   node scripts/design-system/build.mjs [carpeta-salida] [--assets mapa-assets.json]
 *
 * Por defecto escribe en .design-system-export/project/. Ver docs/howto/claude-design.md.
 */
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { build } from "rolldown";
import { colorPartido } from "../../src/lib/partidos/colores.ts";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "../..");
const args = process.argv.slice(2);
const iAssets = args.indexOf("--assets");
const mapaAssets = iAssets >= 0 ? JSON.parse(readFileSync(args[iAssets + 1], "utf8")) : null;
const salidaArg = args.find((a, i) => !a.startsWith("--") && (iAssets < 0 || i !== iAssets + 1));
const SALIDA = resolve(RAIZ, salidaArg ?? ".design-system-export");
const PROYECTO = join(SALIDA, "project");

const TITULO = "Elecciones 29N";
const NAMESPACE = "E29N";
const COMPONENTES = [
  "SiteNav",
  "Tarjeta",
  "Cifra",
  "Leyenda",
  "UltimaActualizacion",
  "Insignia",
  "Boton",
  "CampoTexto",
  "FilaEscanos",
  "ContadorReparto",
  "Dialogo",
  "Cargando",
  "EstadoError",
  "EstadoVacio",
  "ThemeToggle",
];

const escribir = (ruta, contenido) => {
  const destino = join(PROYECTO, ruta);
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, contenido);
};

// ---------------------------------------------------------------- tokens.json
const css = readFileSync(join(RAIZ, "src/app/globals.css"), "utf8").replace(/\r\n/g, "\n");

function bloque(selectorInicio) {
  const i = css.indexOf(selectorInicio);
  if (i < 0) throw new Error(`No encuentro el bloque ${selectorInicio} en globals.css`);
  const abre = css.indexOf("{", i);
  return css.slice(abre + 1, css.indexOf("}", abre));
}
function variables(texto) {
  const out = new Map();
  for (const m of texto.matchAll(/--([a-z0-9-]+):\s*([^;]+);/gi)) out.set(m[1], m[2].trim());
  return out;
}

const claro = variables(bloque(':root,\n[data-theme="light"]'));
const oscuro = variables(bloque('[data-theme="dark"] {'));

const USO = {
  plane: "Fondo de página (body). Todo lo demás se apoya encima.",
  surface:
    "Tarjetas, paneles y el fondo de los gráficos. Los colores de partido se ajustan para contrastar 3:1 con él.",
  "surface-2": "Rellenos sutiles: skeleton de carga, hover de botones y pestañas.",
  ink: "Texto principal, cifras y la pestaña activa (relleno ink con texto plane). Es también el acento: el sistema no tiene color de marca.",
  "ink-muted": "Texto secundario: etiquetas de cifras, leyendas, ejes, horas de actualización.",
  line: "Bordes de tarjeta, separadores, rejilla de gráficos y el anillo de las muestras de color.",
  focus: "Anillo de foco de teclado (2px, separado 2px).",
  good: "Estado correcto (icono o punto). Reservado: nunca para un partido ni una serie.",
  "good-ink": "Texto de estado correcto.",
  warning: "Aviso (icono). P. ej. dato desactualizado. Reservado.",
  "warning-ink": "Texto de aviso: «Sin actualizar desde 21:30:00».",
  critical: "Error (icono). Reservado.",
  "critical-ink": "Texto de error: «No se han podido cargar los datos».",
  scrim: "Fondo semitransparente tras un modal o una hoja inferior. Oscurece en los dos temas.",
};

const coloresBase = [...claro.keys()].map((nombre) => ({
  name: nombre,
  value: { light: claro.get(nombre), dark: oscuro.get(nombre) ?? claro.get(nombre) },
  usage: USO[nombre] ?? "",
}));

// Partidos principales del catálogo oficial 2026 (Congreso), con el color ya ajustado por tema.
const catalogo = JSON.parse(
  readFileSync(join(RAIZ, "data/samples/29n/getPartidosColorAgrup.json"), "utf8"),
);
const partidos2026 = catalogo.elecciones.find((e) => e.eleccion === 2).convocatoria["11-26"]
  .partidos;
const PRINCIPALES = [
  ["7", "pp"],
  ["1", "psoe"],
  ["6", "vox"],
  ["12", "podemos"],
  ["43", "erc"],
  ["42", "jxcat"],
  ["133", "bildu"],
  ["70", "pnv"],
  ["109", "bng"],
  ["28", "cca"],
  ["3", "salf"],
];
const coloresPartido = PRINCIPALES.map(([agrupacion, clave]) => {
  const p = partidos2026[agrupacion];
  return {
    name: `partido-${clave}`,
    value: {
      light: colorPartido(agrupacion, p.color, "claro"),
      dark: colorPartido(agrupacion, p.color, "oscuro"),
    },
    usage: `${p.siglas} (oficial ${p.color.toLowerCase()}, ajustado a 3:1 por tema). Solo para identificar al partido en gráficos, siempre junto a su sigla; nunca como color de texto.`,
  };
});
coloresPartido.push({
  name: "partido-otros",
  value: { light: colorPartido("x", null, "claro"), dark: colorPartido("x", null, "oscuro") },
  usage: "«Otros» y partidos sin color en el catálogo.",
});

const familiaSans = /--font-sans:\s*([^;]+);/.exec(css)[1].replace(/\s+/g, " ").trim();

const tokens = {
  name: TITULO,
  version: 1,
  meta: {
    source: "github",
    repo: "palelo47/election29N",
    paths: {
      tokens: ["src/app/globals.css", "src/lib/partidos/colores.ts"],
      components: ["src/components/ui", "src/components/site-nav.tsx", "src/components/theme"],
    },
    synced: new Date().toISOString(),
  },
  color: {
    themes: [
      { id: "light", name: "Claro" },
      { id: "dark", name: "Oscuro" },
    ],
    tokens: [...coloresBase, ...coloresPartido],
  },
  type: {
    fonts: [],
    families: { sans: familiaSans },
    groups: [
      {
        name: "Cifras",
        family: "sans",
        styles: [
          {
            name: "cifra-principal",
            fontSize: "48px",
            lineHeight: 1,
            fontWeight: 600,
            letterSpacing: "-0.025em",
            sample: "45,3 %",
            usage:
              "La cifra que manda en una vista (escrutado). 36px en móvil. Siempre tabular-nums.",
          },
          {
            name: "cifra",
            fontSize: "30px",
            lineHeight: "36px",
            fontWeight: 600,
            letterSpacing: "-0.025em",
            sample: "137",
            usage: "Cifras de una fila de Cifra (escaños, participación). 24px en móvil.",
          },
        ],
      },
      {
        name: "Texto",
        family: "sans",
        styles: [
          {
            name: "titulo-pagina",
            fontSize: "24px",
            lineHeight: "32px",
            fontWeight: 700,
            letterSpacing: "-0.025em",
            sample: "Pactómetro",
            usage: "h1 de cada sección.",
          },
          {
            name: "titulo-tarjeta",
            fontSize: "16px",
            lineHeight: "24px",
            fontWeight: 600,
            letterSpacing: "-0.025em",
            sample: "Escaños por partido",
            usage: "h2 dentro de Tarjeta.",
          },
          {
            name: "cuerpo",
            fontSize: "16px",
            lineHeight: "24px",
            fontWeight: 400,
            sample: "Los primeros datos llegan a las 21:00.",
            usage: "Texto corrido.",
          },
          {
            name: "secundario",
            fontSize: "14px",
            lineHeight: "20px",
            fontWeight: 400,
            sample: "Actualizado 21:34:05 · 45,3 % escrutado",
            usage: "Etiquetas, leyendas, navegación, marcas de hora. En ink-muted.",
          },
          {
            name: "pie",
            fontSize: "12px",
            lineHeight: "16px",
            fontWeight: 500,
            sample: "PSOE",
            usage: "Siglas dentro de chips de color y notas mínimas.",
          },
        ],
      },
    ],
  },
  spacing: {
    tokens: [
      { name: "space-1", value: "4px", usage: "Separación entre icono y texto." },
      {
        name: "space-1.5",
        value: "6px",
        usage: "Muestra de color ↔ sigla en Leyenda y Cifra; separación vertical de leyendas.",
      },
      {
        name: "space-2",
        value: "8px",
        usage: "Padding vertical de la cabecera; hueco entre pestañas (4px).",
      },
      {
        name: "space-3",
        value: "12px",
        usage: "Título de Tarjeta ↔ contenido; padding de pestañas (horizontal).",
      },
      {
        name: "space-4",
        value: "16px",
        usage: "Margen lateral de página, padding de Tarjeta en móvil, hueco de rejillas de Cifra.",
      },
      { name: "space-5", value: "20px", usage: "Padding de Tarjeta desde 640px." },
      { name: "space-6", value: "24px", usage: "Margen superior del contenido en móvil." },
      { name: "space-8", value: "32px", usage: "Margen superior del contenido desde 640px." },
    ],
  },
  radius: {
    tokens: [
      { name: "radius-sm", value: "4px", usage: "Muestras de color de Leyenda y chips de sigla." },
      { name: "radius-md", value: "6px", usage: "Botones, pestañas de navegación." },
      { name: "radius-lg", value: "8px", usage: "Estados (error, vacío, carga)." },
      { name: "radius-xl", value: "12px", usage: "Tarjeta." },
      { name: "radius-full", value: "9999px", usage: "Punto de color de partido en Cifra." },
    ],
  },
  layout: {
    tokens: [
      {
        name: "ancho-maximo",
        value: "1152px",
        usage: "Ancho máximo del contenido (max-w-6xl), centrado.",
      },
      {
        name: "corte-sm",
        value: "640px",
        usage: "Desde aquí la cabecera va en una fila y la Tarjeta gana padding.",
      },
    ],
  },
};
mkdirSync(PROYECTO, { recursive: true });
escribir("tokens.json", JSON.stringify(tokens, null, 2) + "\n");

// ---------------------------------------------------------------- bundle.js
const shims = join(AQUI, "shims");
const bundleSalida = join(SALIDA, ".tmp-bundle");
await build({
  input: join(AQUI, "entry.ts"),
  cwd: RAIZ,
  logLevel: "warn",
  // "use client" no significa nada fuera de Next: se descarta sin avisar.
  onLog(level, log, handler) {
    if (log.code === "MODULE_LEVEL_DIRECTIVE") return;
    handler(level, log);
  },
  resolve: {
    alias: {
      "@": join(RAIZ, "src"),
      "react/jsx-runtime": join(shims, "jsx-runtime.js"),
      "react/jsx-dev-runtime": join(shims, "jsx-runtime.js"),
      react: join(shims, "react.js"),
      "next/link": join(shims, "next-link.js"),
      "next/navigation": join(shims, "next-navigation.js"),
    },
  },
  transform: { define: { "process.env.NODE_ENV": '"production"' } },
  output: {
    dir: bundleSalida,
    entryFileNames: "bundle.js",
    format: "iife",
    name: NAMESPACE,
    minify: true,
  },
});
let bundle = readFileSync(join(bundleSalida, "bundle.js"), "utf8");
rmSync(bundleSalida, { recursive: true, force: true });
bundle = bundle.replace(/"use client";?/g, "");
if (/<\/script|<!--/i.test(bundle)) throw new Error("El bundle contiene </script o <!--");
bundle = bundle.replace(/^var E29N\s*=/m, "window.E29N =");
const cabecera = {
  format: 4,
  namespace: NAMESPACE,
  components: COMPONENTES.map((name) => ({ name })),
};
escribir("components/bundle.js", `/* @ds-bundle: ${JSON.stringify(cabecera)} */\n${bundle}`);

// ---------------------------------------------------------------- contenido (README, guías, vistas previas)
const CONTENIDO = join(AQUI, "content");
cpSync(CONTENIDO, PROYECTO, { recursive: true });
// Geometría de provincias para las maquetas del mapa (se lee con fetch("../../assets/Mapas/…")).
escribir(
  "assets/Mapas/espana-provincias.json",
  readFileSync(join(RAIZ, "data/static/maps/espana-provincias.topojson"), "utf8"),
);

// ---------------------------------------------------------------- bundle.css (Tailwind de los componentes reales)
const themeInline = /@custom-variant[^\n]+\n|@theme inline \{[\s\S]*?\n\}/g;
const piezas = css.match(themeInline).join("\n");
const fuente = (p) => relative(AQUI, p).replaceAll("\\", "/");
const entradaCss = `@import "tailwindcss" source(none);
@source "${fuente(join(RAIZ, "src/components"))}";
@source "${fuente(join(RAIZ, "src/features/porras"))}";
@source "${fuente(join(PROYECTO, "components"))}";
${piezas}
body { background-color: var(--plane); color: var(--ink); font-family: var(--font-sans); }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
[tabindex="-1"]:focus-visible { outline: none; }
`;
const resultado = await postcss([tailwind()]).process(entradaCss, {
  from: join(AQUI, "entrada.css"),
});
const bundleCss = resultado.css;
if (/<\/style/i.test(bundleCss)) throw new Error("bundle.css contiene </style");
escribir("components/bundle.css", bundleCss);

// ---------------------------------------------------------------- índice
const indice = {
  v: 3,
  layout: "files",
  createdOnFiles: { v: 1, at: new Date().toISOString() },
  title: TITULO,
  namespace: NAMESPACE,
  libraries: [
    { name: "react", version: "18" },
    { name: "react-dom", version: "18" },
  ],
  sections: {},
  groups: mapaAssets ? Object.keys(mapaAssets) : [],
  assetGroups: mapaAssets ?? {},
  blobs: {},
  docs: { sections: [] },
  lastChange: {
    by: "Claude",
    at: new Date().toISOString(),
    via: "Claude Code · scripts/design-system/build.mjs",
    note: "Exportado desde el código (globals.css, colores.ts, componentes de src/components).",
  },
};
writeFileSync(join(SALIDA, "design-system.index.json"), JSON.stringify(indice, null, 2) + "\n");

console.log(`Sistema de diseño exportado en ${PROYECTO}`);
console.log(
  `  ${tokens.color.tokens.length} colores × 2 temas, ${tokens.type.groups.reduce((s, g) => s + g.styles.length, 0)} estilos de texto`,
);
console.log(
  `  bundle.js ${(bundle.length / 1024).toFixed(1)} KB, bundle.css ${(bundleCss.length / 1024).toFixed(1)} KB`,
);
if (!existsSync(join(PROYECTO, "README.md"))) console.warn("  Aviso: falta content/README.md");
