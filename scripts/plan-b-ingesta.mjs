#!/usr/bin/env node
/**
 * Plan B de la noche electoral: ingesta del directo desde un PC (IP residencial).
 *
 * Si Vercel deja de llegar a la API oficial (403 de CloudFront, bloqueo de IPs, timeouts),
 * este script levanta la app en local en modo producción con las credenciales de Redis del
 * entorno elegido y pide cada `--interval` segundos el resumen (y cada pocos ciclos las 52
 * circunscripciones). La app local lee la fuente oficial desde este PC y escribe los datos
 * normalizados en Redis (`live:*`, con `live:meta.origen = "pc"`).
 *
 * En Vercel, cuando su propia lectura falla, el servicio sirve lo guardado en Redis como dato
 * bueno si tiene menos de 2 minutos (`DATO_FRESCO_MS`): la web sigue al día sin redesplegar.
 *
 * Uso:
 *   vercel env pull .env.plan-b.local --environment production --scope srmisco-s-projects
 *   node scripts/plan-b-ingesta.mjs --env-file .env.plan-b.local
 *
 * Opciones:
 *   --env-file <ruta>       Fichero con KV_REST_API_URL y KV_REST_API_TOKEN (obligatorio)
 *   --port <n>              Puerto local (3200)
 *   --interval <s>          Segundos entre lecturas del resumen (30)
 *   --provincias-cada <n>   Cada cuántos ciclos se refrescan las 52 circunscripciones (4)
 *   --skip-build            No compila (usa el .next que ya haya)
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const out = { port: 3200, interval: 30, provinciasCada: 4, skipBuild: false, envFile: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--env-file") out.envFile = argv[++i];
    else if (a === "--port") out.port = Number(argv[++i]);
    else if (a === "--interval") out.interval = Number(argv[++i]);
    else if (a === "--provincias-cada") out.provinciasCada = Number(argv[++i]);
    else if (a === "--skip-build") out.skipBuild = true;
    else if (a === "--help" || a === "-h") out.help = true;
  }
  return out;
}

function leerEnvFile(ruta) {
  const env = {};
  for (const linea of readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const t = linea.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const k = t.slice(0, t.indexOf("=")).trim();
    env[k] = t
      .slice(t.indexOf("=") + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
  }
  return env;
}

const hora = () => new Date().toLocaleTimeString("es-ES", { timeZone: "Europe/Madrid" });
const log = (...a) => console.log(`[${hora()}]`, ...a);

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  const body = await r.json().catch(() => null);
  return { status: r.status, body };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.envFile) {
    console.log(readFileSync(new URL(import.meta.url), "utf8").split("*/")[0]);
    process.exit(args.help ? 0 : 1);
  }
  const ruta = path.resolve(args.envFile);
  if (!existsSync(ruta)) throw new Error(`No existe ${ruta}`);
  const fichero = leerEnvFile(ruta);
  if (!fichero.KV_REST_API_URL || !fichero.KV_REST_API_TOKEN) {
    throw new Error(`${ruta} no tiene KV_REST_API_URL y KV_REST_API_TOKEN`);
  }

  // Las variables explícitas mandan sobre .env.local / .env.production.local de la carpeta.
  const env = {
    ...process.env,
    ...fichero,
    NODE_ENV: "production",
    LIVE_SOURCE: "api",
    ELECTION_SIMULATION: "false",
    ELECTION_MOCK_DATA: "",
    PORRAS_RESULTADO_SIMULADO: "",
    LIVE_INGEST_ORIGIN: "pc",
  };
  const shell = process.platform === "win32";

  if (!args.skipBuild) {
    log("Compilando (next build)…");
    const b = spawnSync("npx", ["next", "build"], { env, stdio: "inherit", shell });
    if (b.status !== 0) throw new Error("next build ha fallado");
  }

  log(`Arrancando la app en http://localhost:${args.port} (origen «pc»)…`);
  const server = spawn("npx", ["next", "start", "-p", String(args.port)], {
    env,
    stdio: ["ignore", "inherit", "inherit"],
    shell,
  });
  const parar = () => {
    server.kill();
    process.exit(0);
  };
  process.on("SIGINT", parar);
  process.on("SIGTERM", parar);

  const base = `http://localhost:${args.port}`;
  for (let i = 0; ; i += 1) {
    try {
      await getJson(`${base}/api/live/estado`);
      break;
    } catch {
      if (i > 120) throw new Error("La app local no arranca");
      await new Promise((r) => setTimeout(r, 1_000));
    }
  }

  let ciclo = 0;
  for (;;) {
    const inicio = Date.now();
    try {
      const { status, body } = await getJson(`${base}/api/live/resumen?e=congreso`);
      if (status === 200 && body) {
        const escanos = Object.values(body.cabecera?.escanos ?? {}).reduce((s, n) => s + n, 0);
        log(
          `resumen OK · ${Number(body.cabecera?.porcEscrutado ?? 0).toFixed(2)} % escrutado · ` +
            `${escanos} escaños${body.stale ? ` · ⚠ STALE: ${body.error}` : ""}`,
        );
        if (ciclo % args.provinciasCada === 0) {
          const ids = (body.circunscripciones ?? []).map((c) => c.ambitoId);
          let ok = 0;
          for (let k = 0; k < ids.length; k += 4) {
            const lote = await Promise.all(
              ids
                .slice(k, k + 4)
                .map((id) => getJson(`${base}/api/live/ambito/${id}`).catch(() => null)),
            );
            ok += lote.filter((r) => r?.status === 200 && !r.body?.stale).length;
          }
          log(`circunscripciones: ${ok}/${ids.length} al día`);
        }
      } else {
        log(`⚠ resumen HTTP ${status}: ${body?.error ?? "sin cuerpo"}`);
      }
    } catch (err) {
      log(`⚠ error: ${err instanceof Error ? err.message : String(err)}`);
    }
    ciclo += 1;
    const espera = Math.max(1_000, args.interval * 1_000 - (Date.now() - inicio));
    await new Promise((r) => setTimeout(r, espera));
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
