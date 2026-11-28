#!/usr/bin/env node
/**
 * Inicializa o rota el código de administrador de `/porras/admin` en Upstash Redis,
 * almacenando únicamente su hash scrypt con sal aleatoria (`porras:admin:code`).
 *
 * Uso:
 *   npm run porras:init-admin
 *   npm run porras:init-admin -- --code "mi-codigo-secreto-largo"
 *
 * Lee `KV_REST_API_URL` y `KV_REST_API_TOKEN` del entorno o de `.env.local`.
 */
import { randomBytes, scryptSync } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ADMIN_CODE_REDIS_KEY = "porras:admin:code";

function loadDotEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const rawVal = trimmed.slice(eq + 1).trim();
    const val = rawVal.replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseCodeArg(argv) {
  const idx = argv.indexOf("--code");
  if (idx !== -1 && argv[idx + 1]) return argv[idx + 1].trim();
  return process.env.PORRAS_ADMIN_CODE?.trim() || "";
}

async function main() {
  loadDotEnvLocal();

  const url = (process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL)?.replace(
    /\/+$/,
    "",
  );
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    console.error(
      "Error: faltan KV_REST_API_URL y KV_REST_API_TOKEN (ejecuta `vercel env pull .env.local` o defínelas en el entorno).",
    );
    process.exit(1);
  }

  let code = parseCodeArg(process.argv.slice(2));
  let generated = false;
  if (!code) {
    code = randomBytes(24).toString("base64url");
    generated = true;
  }

  if (code.length < 8) {
    console.error("Error: el código de administrador debe tener al menos 8 caracteres.");
    process.exit(1);
  }

  const salt = randomBytes(16);
  const derived = scryptSync(code, salt, 64, { N: 16_384, r: 8, p: 1 });
  const record = {
    version: 1,
    algo: "scrypt",
    saltHex: salt.toString("hex"),
    hashHex: derived.toString("hex"),
    createdAt: new Date().toISOString(),
  };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(["SET", ADMIN_CODE_REDIS_KEY, JSON.stringify(record)]),
  });

  if (!response.ok) {
    console.error(`Error guardando hash en Upstash Redis: HTTP ${response.status}`);
    process.exit(1);
  }

  const payload = await response.json();
  if (payload.error) {
    console.error(`Error de Upstash Redis: ${payload.error}`);
    process.exit(1);
  }

  console.log(`Hash scrypt guardado en Upstash Redis bajo '${ADMIN_CODE_REDIS_KEY}'.`);
  if (generated) {
    console.log("Código generado (guárdalo ahora, no se vuelve a mostrar ni se guarda en claro):");
    console.log(code);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
