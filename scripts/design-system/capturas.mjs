#!/usr/bin/env node
/**
 * Capturas de las pantallas reales para el grupo "Pantallas" del sistema de diseño.
 * Con la app ya arrancada (mejor en modo simulación, ver docs/howto/claude-design.md):
 *
 *   node scripts/design-system/capturas.mjs [carpeta-salida] [--url http://localhost:3000]
 *
 * Saca cada sección en escritorio con tema claro (1280 px) y en móvil con tema oscuro (390 px).
 */
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const iUrl = args.indexOf("--url");
const BASE = iUrl >= 0 ? args[iUrl + 1] : "http://localhost:3000";
const SALIDA = resolve(
  args.find((a, i) => !a.startsWith("--") && (iUrl < 0 || i !== iUrl + 1)) ??
    ".design-system-export/capturas",
);
mkdirSync(SALIDA, { recursive: true });

const PANTALLAS = [
  ["portada", "/"],
  ["pactometro", "/pactometro"],
  ["historicos", "/historico"],
  ["mapa", "/mapa"],
  ["porra", "/porras/11111111-1111-4111-8111-111111111111"],
  ["admin", "/porras/admin"],
  ["estado", "/estado"],
];
const VARIANTES = [
  { sufijo: "escritorio-claro", viewport: { width: 1280, height: 900 }, tema: "light" },
  { sufijo: "movil-oscuro", viewport: { width: 390, height: 844 }, tema: "dark" },
];

const navegador = await chromium.launch();
const errores = [];
for (const v of VARIANTES) {
  const ctx = await navegador.newContext({
    viewport: v.viewport,
    colorScheme: v.tema === "dark" ? "dark" : "light",
  });
  await ctx.addInitScript((tema) => {
    try {
      localStorage.setItem("tema", tema);
    } catch {}
  }, v.tema);
  for (const [nombre, ruta] of PANTALLAS) {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errores.push(`${nombre}/${v.sufijo}: ${e.message}`));
    await p.goto(BASE + ruta, { waitUntil: "networkidle" });
    await p.waitForTimeout(2500); // primera respuesta de /api/live y animaciones
    const fichero = join(SALIDA, `${nombre}-${v.sufijo}.png`);
    await p.screenshot({ path: fichero, fullPage: true });
    console.log(fichero);
    await p.close();
  }
  await ctx.close();
}
await navegador.close();
if (errores.length) console.warn(errores.join("\n"));
