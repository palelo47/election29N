#!/usr/bin/env node
/**
 * Proxy local para la API oficial protegida con el desafío de AWS WAF (29N, desde las 21:00).
 *
 * CloudFront responde `202` vacío con `x-amzn-waf-action: challenge` a cualquier cliente sin
 * la cookie `aws-waf-token`, que solo genera un navegador al ejecutar `challenge.js`. Este proxy
 * abre la web oficial con Chromium (Playwright), saca la cookie y reenvía `/backend-difu/*` con
 * ella. Si vuelve a recibir el desafío, renueva el token y reintenta.
 *
 * Uso: node scripts/waf-proxy.mjs [--port 3300] [--env-file .env.plan-b.local] [--token-file <ruta>]
 * y en el Plan B: OFFICIAL_API_BASE_URL=http://localhost:3300
 * Con --env-file (KV_REST_API_URL/TOKEN) deja el token en Redis (`config:wafToken`): Vercel
 * lo usa para leer la API oficial él mismo. Con --token-file lo escribe también en un fichero.
 */
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const ORIGEN = "https://resultados.29neleccionesgenerales.es";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";
const args = process.argv.slice(2);
const PORT = Number(args[args.indexOf("--port") + 1]) || 3300;
const TOKEN_FILE = args.includes("--token-file") ? args[args.indexOf("--token-file") + 1] : null;
const ENV_FILE = args.includes("--env-file") ? args[args.indexOf("--env-file") + 1] : null;
const RENOVAR_MS = 30 * 60_000;

function leerEnvFile(ruta) {
  const env = {};
  for (const linea of readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const t = linea.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    env[t.slice(0, t.indexOf("=")).trim()] = t
      .slice(t.indexOf("=") + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
  }
  return env;
}
const kv = ENV_FILE ? leerEnvFile(ENV_FILE) : {};

/** Deja el token en Redis para que Vercel lo use (`config:wafToken`, 1 día). */
async function publicarToken(valor) {
  const url = kv.KV_REST_API_URL?.replace(/\/+$/, "");
  if (!url || !kv.KV_REST_API_TOKEN) return;
  const r = await fetch(`${url}/set/config:wafToken/${encodeURIComponent(valor)}?EX=86400`, {
    headers: { Authorization: `Bearer ${kv.KV_REST_API_TOKEN}` },
  });
  if (!r.ok) throw new Error(`Redis respondió HTTP ${r.status}`);
}

const hora = () => new Date().toLocaleTimeString("es-ES", { timeZone: "Europe/Madrid" });
const log = (...a) => console.log(`[${hora()}] waf-proxy`, ...a);

// El token dura días: se reutiliza el último guardado en --token-file al arrancar.
let token =
  TOKEN_FILE && existsSync(TOKEN_FILE) ? readFileSync(TOKEN_FILE, "utf8").trim() || null : null;
let tokenEn = 0;
let renovando = null;

/**
 * Abre con Chromium una ruta de la API (y, si no basta, la portada): si el desafío está activo,
 * el navegador lo resuelve y CloudFront deja la cookie. El desafío no es permanente (aparece en
 * los picos de tráfico, como el de las 21:00): sin desafío no hay cookie y devuelve null.
 */
async function obtenerToken() {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ userAgent: UA, locale: "es-ES" });
    const page = await ctx.newPage();
    for (const url of [`${ORIGEN}/backend-difu/web/getConfig`, `${ORIGEN}/`]) {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
      for (let i = 0; i < 40; i += 1) {
        const c = (await ctx.cookies()).find((x) => x.name === "aws-waf-token");
        if (c) return c.value;
        await page.waitForTimeout(500);
      }
    }
    return null;
  } finally {
    await browser.close();
  }
}

/** Como mucho un intento con Chromium cada 20 s, aunque el desafío siga. */
const MIN_ENTRE_INTENTOS_MS = 20_000;

async function renovarToken(motivo) {
  if (!renovando && Date.now() - tokenEn >= MIN_ENTRE_INTENTOS_MS) {
    renovando = (async () => {
      const t0 = Date.now();
      tokenEn = Date.now();
      const nuevo = await obtenerToken();
      if (!nuevo) {
        log(`sin desafío activo: no hay token nuevo (${motivo}, ${Date.now() - t0} ms)`);
        return;
      }
      token = nuevo;
      if (TOKEN_FILE) writeFileSync(TOKEN_FILE, token);
      await publicarToken(token).catch((e) =>
        log(`⚠ no se pudo dejar el token en Redis: ${e.message}`),
      );
      log(`token renovado (${motivo}) en ${Date.now() - t0} ms`);
    })()
      .catch((e) => log(`⚠ Chromium: ${e instanceof Error ? e.message : String(e)}`))
      .finally(() => {
        renovando = null;
      });
  }
  return renovando;
}

async function pedir(ruta) {
  return fetch(`${ORIGEN}${ruta}`, {
    headers: {
      "User-Agent": UA,
      Accept: "application/json",
      ...(token ? { Cookie: `aws-waf-token=${token}` } : {}),
    },
    signal: AbortSignal.timeout(20_000),
  });
}

const desafio = (r) => r.status === 202 || r.headers.get("x-amzn-waf-action") === "challenge";

createServer(async (req, res) => {
  const ruta = req.url ?? "/";
  if (req.method !== "GET" || !ruta.startsWith("/backend-difu/")) {
    res.writeHead(404).end();
    return;
  }
  try {
    // Renovación preventiva en segundo plano: no bloquea la petición.
    if (token && Date.now() - tokenEn > RENOVAR_MS) void renovarToken("caducidad");
    let r = await pedir(ruta);
    if (desafio(r)) {
      await renovarToken("desafío");
      r = await pedir(ruta);
    }
    const cuerpo = Buffer.from(await r.arrayBuffer());
    if (desafio(r)) log(`⚠ sigue el desafío tras renovar: ${ruta}`);
    res.writeHead(r.status, {
      "Content-Type": r.headers.get("content-type") ?? "application/json",
    });
    res.end(cuerpo);
  } catch (err) {
    log(`⚠ ${ruta}: ${err instanceof Error ? err.message : String(err)}`);
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "waf-proxy" }));
  }
}).listen(PORT, async () => {
  log(`escuchando en http://localhost:${PORT}`);
  await renovarToken("arranque").catch((e) => log(`⚠ ${e.message}`));
});
