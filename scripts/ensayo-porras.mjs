#!/usr/bin/env node
/**
 * Ensayo de porras: crea varias porras con 5-10 participantes, sigue la clasificación con
 * resultados simulados y las finaliza, con una captura de pantalla de cada paso.
 *
 * Funciona contra `npm run dev:mock` (local) o contra el despliegue `dev` de Vercel, que debe
 * tener `PORRAS_RESULTADO_SIMULADO=true` (y, si se quiere un escrutinio a medias,
 * `PORRAS_RESULTADO_SIMULADO_PCT`). Nunca se debe lanzar contra producción: el script se niega.
 *
 * Uso (por fases, para poder cambiar el % simulado entre una y otra):
 *   node scripts/ensayo-porras.mjs crear      # login, alta de porras, participaciones
 *   node scripts/ensayo-porras.mjs seguir     # clasificación en directo (escritorio y móvil)
 *   node scripts/ensayo-porras.mjs finalizar  # cierre manual, foto final y listado
 *   node scripts/ensayo-porras.mjs todo       # las tres seguidas
 *
 * Variables:
 *   ENSAYO_BASE_URL        Por defecto http://localhost:3000 (dev: https://election29n-dev.vercel.app)
 *   PORRAS_ADMIN_CODE      Código de /porras/admin (o ENSAYO_ADMIN_CODE_FILE con el código)
 *   VERCEL_BYPASS          Secreto «Protection Bypass for Automation» para el despliegue dev
 *   ENSAYO_TAG             Prefijo de las capturas, para no pisar las de una pasada anterior
 *   ENSAYO_OUT             Carpeta de capturas (por defecto ./test-results/ensayo-porras, ignorada por Git)
 *   ENSAYO_RESET_RATE_LIMIT=true  Con KV_REST_API_URL/TOKEN (de .env.local, entorno dev), borra
 *                          el límite de envíos públicos (10 cada 15 min por IP) entre participantes.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const BASE = (process.env.ENSAYO_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const OUT = path.resolve(process.env.ENSAYO_OUT ?? "test-results/ensayo-porras");
const STATE_FILE = path.join(OUT, "estado.json");
const fase = process.argv[2] ?? "todo";
/** Prefijo de las capturas (p. ej. `35` y `100` para dos pasadas de «seguir»). */
const TAG = process.env.ENSAYO_TAG ? `${process.env.ENSAYO_TAG}-` : "";

if (/^https:\/\/election29n\.vercel\.app/.test(BASE)) {
  console.error("Este ensayo crea datos de prueba: no se lanza contra producción.");
  process.exit(1);
}

function loadDotEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const k = t.slice(0, t.indexOf("=")).trim();
    if (!process.env[k])
      process.env[k] = t
        .slice(t.indexOf("=") + 1)
        .trim()
        .replace(/^["']|["']$/g, "");
  }
}

function adminCode() {
  if (process.env.ENSAYO_ADMIN_CODE_FILE) {
    return readFileSync(process.env.ENSAYO_ADMIN_CODE_FILE, "utf8").trim();
  }
  return process.env.PORRAS_ADMIN_CODE?.trim() || "mock-admin-29n";
}

// ------------------------------------------------------------------ datos del ensayo

const PORRAS = [
  {
    nombre: "Ensayo · Oficina (España)",
    tipo: "espana",
    participantes: [
      ["Marta", { pp: 141, psoe: 118, vox: 36, fa: 22, regionalistas: 33 }, "Restos en Madrid."],
      ["Carlos", { pp: 136, psoe: 124, vox: 34, fa: 24, regionalistas: 32 }, ""],
      ["Lucía", { pp: 145, psoe: 112, vox: 40, fa: 19, regionalistas: 34 }, ""],
      ["Nuria", { pp: 133, psoe: 121, vox: 36, fa: 30, regionalistas: 30 }, "Voto útil."],
      ["Iker", { pp: 150, psoe: 105, vox: 45, fa: 18, regionalistas: 32 }, ""],
      ["Sara", { pp: 128, psoe: 130, vox: 30, fa: 33, regionalistas: 29 }, ""],
      ["Andrés", { pp: 139, psoe: 119, vox: 33, fa: 31, regionalistas: 28 }, "Calcado a 2023."],
    ],
  },
  {
    nombre: "Ensayo · Familia (Catalunya)",
    tipo: "catalunya",
    participantes: [
      ["Jordi", { psc: 19, erc: 7, junts: 7, pp: 6, vox: 2, comuns: 7, otros: 0 }, ""],
      ["Montse", { psc: 16, erc: 9, junts: 8, pp: 5, vox: 3, comuns: 6, otros: 1 }, ""],
      ["Pau", { psc: 21, erc: 6, junts: 6, pp: 7, vox: 3, comuns: 5, otros: 0 }, ""],
      ["Laia", { psc: 18, erc: 8, junts: 9, pp: 4, vox: 2, comuns: 6, otros: 1 }, "Junts sube."],
      ["Arnau", { psc: 20, erc: 7, junts: 7, pp: 6, vox: 2, comuns: 6, otros: 0 }, ""],
    ],
  },
  {
    nombre: "Ensayo · Amigos (España)",
    tipo: "espana",
    participantes: [
      ["Ana", { pp: 137, psoe: 121, vox: 33, fa: 31, regionalistas: 28 }, ""],
      ["Bruno", { pp: 160, psoe: 100, vox: 40, fa: 20, regionalistas: 30 }, "Mayoría PP+VOX."],
      ["Celia", { pp: 125, psoe: 135, vox: 28, fa: 34, regionalistas: 28 }, ""],
      ["Dani", { pp: 140, psoe: 115, vox: 38, fa: 25, regionalistas: 32 }, ""],
      ["Elena", { pp: 132, psoe: 126, vox: 31, fa: 29, regionalistas: 32 }, ""],
      ["Fede", { pp: 147, psoe: 110, vox: 42, fa: 21, regionalistas: 30 }, ""],
      ["Gema", { pp: 135, psoe: 120, vox: 35, fa: 30, regionalistas: 30 }, ""],
      ["Hugo", { pp: 155, psoe: 108, vox: 30, fa: 27, regionalistas: 30 }, ""],
      ["Irene", { pp: 138, psoe: 122, vox: 32, fa: 30, regionalistas: 28 }, ""],
      ["Javi", { pp: 129, psoe: 128, vox: 37, fa: 26, regionalistas: 30 }, "Empate técnico."],
    ],
  },
];

// ------------------------------------------------------------------ utilidades

let paso = 0;
async function captura(page, nombre, opts = {}) {
  paso += 1;
  await page.waitForTimeout(opts.esperaMs ?? 600);
  const file = path.join(OUT, `${TAG}${fase}-${String(paso).padStart(2, "0")}-${nombre}.png`);
  await page.screenshot({ path: file, fullPage: opts.fullPage ?? true });
  console.log(`CAPTURA ${file}`);
  return file;
}

function readState() {
  return existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : { porras: [] };
}

function writeState(state) {
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

async function resetRateLimit() {
  if (process.env.ENSAYO_RESET_RATE_LIMIT !== "true") return;
  const url = process.env.KV_REST_API_URL?.replace(/\/+$/, "");
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return;
  const h = { Authorization: `Bearer ${token}` };
  let cursor = "0";
  do {
    const r = await fetch(`${url}/scan/${cursor}/match/rl:*:porras-public-*/count/200`, {
      headers: h,
    });
    const { result } = await r.json();
    cursor = String(result[0]);
    for (const key of result[1])
      await fetch(`${url}/del/${encodeURIComponent(key)}`, { headers: h });
  } while (cursor !== "0");
}

async function abrirNavegador() {
  const browser = await chromium.launch();
  const headers = {};
  if (process.env.VERCEL_BYPASS) {
    headers["x-vercel-protection-bypass"] = process.env.VERCEL_BYPASS;
    headers["x-vercel-set-bypass-cookie"] = "true";
  }
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    extraHTTPHeaders: headers,
  });
  return { browser, context };
}

async function login(page, { capturar = false } = {}) {
  await page.goto(`${BASE}/porras/admin`);
  const campo = page.locator("#admin-codigo");
  const listado = page.getByRole("heading", { name: "Porras", exact: true });
  await Promise.race([campo.waitFor(), listado.waitFor()]);
  if (await campo.isVisible()) {
    if (capturar) await captura(page, "admin-login");
    await campo.fill(adminCode());
    await page.getByRole("button", { name: "Entrar" }).click();
  }
  await listado.waitFor();
}

async function listado(page) {
  const r = await page.request.get(`${BASE}/api/porras/admin/porras`);
  if (!r.ok()) throw new Error(`Listado de porras: HTTP ${r.status()}`);
  return (await r.json()).porras;
}

// ------------------------------------------------------------------ fases

async function faseCrear(context) {
  const page = await context.newPage();
  await login(page, { capturar: true });

  // Borra las porras de un ensayo anterior (solo las suyas, por el prefijo del nombre).
  for (const vieja of await listado(page)) {
    if (!vieja.nombre.startsWith("Ensayo · ")) continue;
    const r = await page.request.delete(`${BASE}/api/porras/admin/porras/${vieja.id}`);
    if (!r.ok()) throw new Error(`Borrar ${vieja.nombre}: HTTP ${r.status()}`);
  }
  await page.reload();
  await page.getByRole("heading", { name: "Porras", exact: true }).waitFor();
  await captura(page, "admin-listado-inicial");

  const state = { porras: [] };
  for (const [i, def] of PORRAS.entries()) {
    await page.getByRole("button", { name: "Nueva porra" }).click();
    await page.locator("#porra-nombre").fill(def.nombre);
    // Cierre dentro de 3 h (hora de Madrid): el ensayo funciona también después de las 20:00 del
    // 29N. La primera porra se cierra a mano en la fase «finalizar».
    await page.locator("#porra-cierre").fill(madridDentroDeHoras(3));
    await page.locator(`input[name="tipo-porra"][value="${def.tipo}"]`).check();
    if (i === 0) await captura(page, "admin-nueva-porra");
    await page.getByRole("button", { name: "Guardar" }).click();
    await page.getByRole("heading", { name: "Porras", exact: true }).waitFor();
    const creada = (await listado(page)).find((p) => p.nombre === def.nombre);
    state.porras.push({ id: creada.id, nombre: def.nombre, tipo: def.tipo });
  }
  writeState(state);
  await captura(page, "admin-porras-creadas");

  // Participaciones: la primera de cada porra por el formulario público; el resto por la API.
  const publico = await context.newPage();
  await publico.setViewportSize({ width: 430, height: 932 });
  for (const [i, def] of PORRAS.entries()) {
    const { id } = state.porras[i];
    await resetRateLimit();
    for (const [j, [nombre, escanos, nota]] of def.participantes.entries()) {
      if (j === 0) {
        await publico.goto(`${BASE}/porras/${id}`);
        await publico.locator("#porra-nombre").fill(nombre);
        if (i === 0) await captura(publico, `publico-formulario-vacio-${def.tipo}`);
        for (const [op, n] of Object.entries(escanos)) {
          await publico.locator(`#escanos-${op}`).fill(String(n));
        }
        if (nota) await publico.locator("#porra-nota").fill(nota);
        // La barra de envío es fija: capturas de pantalla visible (no de página completa).
        await publico.evaluate(() => window.scrollTo(0, 0));
        await captura(publico, `publico-formulario-datos-${def.tipo}`, { fullPage: false });
        await publico.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await captura(publico, `publico-formulario-escanos-${def.tipo}`, { fullPage: false });
        await publico.getByRole("button", { name: "Enviar participación" }).click();
        // Tras un envío correcto el formulario lleva a la portada (PR-16)
        await publico.waitForURL(`${BASE}/`);
        await captura(publico, `publico-enviado-${def.tipo}`, { fullPage: false });
      } else {
        const r = await publico.request.post(`${BASE}/api/porras/${id}`, {
          data: { nombre, nota, escanos, respuestas: {} },
          // En local (dev:mock) cada participante cuenta como una IP distinta para el límite de
          // envíos; Vercel reescribe esta cabecera, así que allí no tiene efecto.
          headers: { "x-forwarded-for": `10.29.${i}.${j}` },
        });
        if (r.status() !== 201) {
          throw new Error(`Participación de ${nombre}: HTTP ${r.status()} ${await r.text()}`);
        }
      }
    }
  }

  await page.reload();
  await page.getByRole("heading", { name: "Porras", exact: true }).waitFor();
  await captura(page, "admin-listado-con-participantes");

  // Participaciones de la primera porra, vistas por quien organiza
  await page
    .locator("li", { hasText: PORRAS[0].nombre })
    .getByRole("button", { name: "Participaciones" })
    .click();
  await page.getByText(PORRAS[0].participantes[1][0], { exact: true }).waitFor();
  await captura(page, "admin-participaciones");

  // Clasificación pública con la porra aún abierta: no enseña apuestas
  await publico.goto(`${BASE}/porras/${state.porras[0].id}/clasificacion`);
  await publico.getByText("La clasificación se publica al cerrar la porra").waitFor();
  await captura(publico, "publico-clasificacion-abierta", { fullPage: false });
}

/**
 * La clasificación pública pasa por la CDN (`s-maxage=15`): tras cerrar o finalizar puede tardar
 * unos segundos en cambiar. Recarga hasta ver `texto` (o falla a los ~60 s).
 */
async function esperarTextoRecargando(page, texto) {
  for (let i = 0; i < 12; i += 1) {
    if (
      await page
        .getByText(texto)
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      return;
    }
    await page.waitForTimeout(5_000);
    await page.reload();
    await page.waitForLoadState("networkidle");
  }
  throw new Error(`No aparece «${texto}» en ${page.url()}`);
}

async function faseSeguir(context) {
  const state = readState();
  const page = await context.newPage();
  await login(page);
  for (const porra of state.porras) {
    await page
      .locator("li", { hasText: porra.nombre })
      .getByRole("button", { name: /Seguir|Resultados/ })
      .click();
    await page.getByRole("button", { name: "← Porras" }).first().waitFor();
    await page.waitForLoadState("networkidle");
    await captura(page, `seguir-${porra.tipo}-${slug(porra.nombre)}`, { esperaMs: 1200 });
    await page.getByRole("button", { name: "← Porras" }).first().click();
    await page.getByRole("heading", { name: "Porras", exact: true }).waitFor();
  }
  // Móvil
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .locator("li", { hasText: state.porras[0].nombre })
    .getByRole("button", { name: /Seguir|Resultados/ })
    .click();
  await page.waitForLoadState("networkidle");
  await captura(page, "seguir-movil", { esperaMs: 1200 });
}

async function faseFinalizar(context) {
  const state = readState();
  const page = await context.newPage();
  await login(page);

  // Cierre manual de la primera porra y el formulario público ya cerrado
  const primera = state.porras[0];
  await page
    .locator("li", { hasText: primera.nombre })
    .getByRole("button", { name: "Editar" })
    .click();
  await page.getByText("Cerrar porra manualmente").click();
  await captura(page, "admin-cerrar-manualmente");
  await page.getByRole("button", { name: "Guardar" }).click();
  await page.getByRole("heading", { name: "Porras", exact: true }).waitFor();
  await captura(page, "admin-listado-cerrada");

  const publico = await context.newPage();
  await publico.setViewportSize({ width: 430, height: 932 });
  await publico.goto(`${BASE}/porras/${primera.id}`);
  await publico.waitForLoadState("networkidle");
  await captura(publico, "publico-porra-cerrada");

  // Desde el enlace de siempre, la clasificación pública en directo (móvil y escritorio)
  await publico.getByRole("link", { name: "Ver la clasificación" }).click();
  await publico.waitForURL(`${BASE}/porras/${primera.id}/clasificacion`);
  await esperarTextoRecargando(publico, "Va ganando");
  await captura(publico, "publico-clasificacion-directo-movil", { esperaMs: 1200 });
  const publicoEscritorio = await context.newPage();
  await publicoEscritorio.goto(`${BASE}/porras/${primera.id}/clasificacion`);
  await esperarTextoRecargando(publicoEscritorio, "Va ganando");
  await captura(publicoEscritorio, "publico-clasificacion-directo-escritorio", { esperaMs: 1200 });

  for (const porra of state.porras) {
    await page
      .locator("li", { hasText: porra.nombre })
      .getByRole("button", { name: /Seguir|Resultados/ })
      .click();
    await page.getByRole("button", { name: "Finalizar porra" }).click();
    await captura(page, `finalizar-confirmar-${slug(porra.nombre)}`);
    await page.getByRole("button", { name: /Sí, finalizar/ }).click();
    // La vista final debe salir en cuanto se confirma, sin esperar al siguiente refresco.
    await page.getByText("Clasificación final").waitFor({ timeout: 4_000 });
    await page.waitForLoadState("networkidle");
    await captura(page, `final-${slug(porra.nombre)}`, { esperaMs: 1200 });
    await page
      .getByRole("button", { name: /Porras/ })
      .first()
      .click();
    await page.getByRole("heading", { name: "Porras", exact: true }).waitFor();
  }
  await captura(page, "admin-listado-finalizadas");

  // Clasificación pública final (podio), tal como la ven los participantes
  await publicoEscritorio.goto(`${BASE}/porras/${primera.id}/clasificacion`);
  await esperarTextoRecargando(publicoEscritorio, "Clasificación final");
  await captura(publicoEscritorio, "publico-clasificacion-final-escritorio", { esperaMs: 1200 });
  await publico.goto(`${BASE}/porras/${state.porras[1].id}/clasificacion`);
  await esperarTextoRecargando(publico, "Clasificación final");
  await captura(publico, "publico-clasificacion-final-movil", { esperaMs: 1200 });
}

/** «2026-11-29T23:10» en hora de Madrid, para el `datetime-local` del cierre. */
function madridDentroDeHoras(horas) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(Date.now() + horas * 3_600_000))
      .map((p) => [p.type, p.value]),
  );
  return `${partes.year}-${partes.month}-${partes.day}T${partes.hour}:${partes.minute}`;
}

function slug(s) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// ------------------------------------------------------------------ main

loadDotEnvLocal();
mkdirSync(OUT, { recursive: true });
const { browser, context } = await abrirNavegador();
try {
  if (fase === "crear" || fase === "todo") await faseCrear(context);
  if (fase === "seguir" || fase === "todo") await faseSeguir(context);
  if (fase === "finalizar" || fase === "todo") await faseFinalizar(context);
} finally {
  await browser.close();
}
