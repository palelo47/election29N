import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

export const DEFAULT_MOCK_PORT = "3000";
export const DEFAULT_MOCK_SPEED = "120";
export const DEFAULT_MOCK_POLL_MS = "2000";
export const DEFAULT_MOCK_ADMIN_CODE = "mock-admin-29n";

export function parseMockArgs(argv) {
  const extraArgs = [];
  let prod = false;
  let skipBuild = false;
  let help = false;
  let port;
  let speed;
  let pollMs;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--prod") {
      prod = true;
    } else if (arg === "--skip-build") {
      skipBuild = true;
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--port" || arg === "-p") {
      port = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--port=")) {
      port = arg.slice("--port=".length);
    } else if (arg === "--speed") {
      speed = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--speed=")) {
      speed = arg.slice("--speed=".length);
    } else if (arg === "--poll-ms") {
      pollMs = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--poll-ms=")) {
      pollMs = arg.slice("--poll-ms=".length);
    } else {
      extraArgs.push(arg);
    }
  }

  return { prod, skipBuild, help, port, speed, pollMs, extraArgs };
}

export function buildMockEnv(baseEnv = process.env, options = {}) {
  const adminCode = baseEnv.PORRAS_ADMIN_CODE?.trim() || DEFAULT_MOCK_ADMIN_CODE;
  return {
    ...baseEnv,
    ELECTION_MOCK_DATA: "true",
    LIVE_SOURCE: "simulacion",
    ELECTION_SIMULATION: "true",
    SIMULATION_SPEED: options.speed || baseEnv.SIMULATION_SPEED || DEFAULT_MOCK_SPEED,
    SIMULATION_POLL_MS: options.pollMs || baseEnv.SIMULATION_POLL_MS || DEFAULT_MOCK_POLL_MS,
    KV_REST_API_URL: "",
    KV_REST_API_TOKEN: "",
    UPSTASH_REDIS_REST_URL: "",
    UPSTASH_REDIS_REST_TOKEN: "",
    PORRAS_ADMIN_CODE: adminCode,
  };
}

function printHelp() {
  console.log(`Uso: npm run dev:mock [-- opciones]

Levanta la aplicación en local con datos mock/históricos (simulación de 2023 y almacén en memoria),
sin necesidad de credenciales externas ni de modificar .env.local.

Opciones:
  -p, --port <puerto>    Puerto HTTP (por defecto: ${DEFAULT_MOCK_PORT})
  --speed <factor>       Velocidad de simulación (por defecto: ${DEFAULT_MOCK_SPEED})
  --poll-ms <ms>         Intervalo de refresco en ms (por defecto: ${DEFAULT_MOCK_POLL_MS})
  --prod                 Compila y sirve en modo producción (next build + next start)
  --skip-build           Con --prod, omite next build y usa .next existente
  -h, --help             Muestra esta ayuda`);
}

function resolveNextBin() {
  const require = createRequire(import.meta.url);
  return require.resolve("next/dist/bin/next");
}

function main() {
  const parsed = parseMockArgs(process.argv.slice(2));
  if (parsed.help) {
    printHelp();
    return;
  }

  const port = parsed.port || process.env.PORT || DEFAULT_MOCK_PORT;
  const mockEnv = buildMockEnv(process.env, {
    speed: parsed.speed,
    pollMs: parsed.pollMs,
  });
  const nextBin = resolveNextBin();

  console.log("\n=== Election Night 29N · Modo local con datos mock ===");
  console.log(`  URL:                http://localhost:${port}`);
  console.log(`  Rutas:              /, /pactometro, /historico, /porras/admin, /estado, /muestra`);
  console.log(
    `  Porras mock:        /porras/11111111-1111-4111-8111-111111111111 (España) · /porras/22222222-2222-4222-8222-222222222222 (Catalunya)`,
  );
  console.log(
    `  Fuente en directo:  simulacion (escrutinio 2023, x${mockEnv.SIMULATION_SPEED}, poll ${mockEnv.SIMULATION_POLL_MS} ms)`,
  );
  console.log(`  Almacenamiento:     memoria local con seed automático (sin Upstash Redis)`);
  console.log(`  Admin Porras:       PORRAS_ADMIN_CODE=${mockEnv.PORRAS_ADMIN_CODE}`);
  console.log("======================================================\n");

  if (parsed.prod && !parsed.skipBuild) {
    const buildResult = spawnSync(process.execPath, [nextBin, "build"], {
      stdio: "inherit",
      env: mockEnv,
    });
    if (buildResult.status !== 0) {
      process.exit(buildResult.status ?? 1);
    }
  }

  const nextCommand = parsed.prod ? "start" : "dev";
  const nextArgs = [nextBin, nextCommand, "--port", String(port), ...parsed.extraArgs];
  const child = spawn(process.execPath, nextArgs, {
    stdio: "inherit",
    env: mockEnv,
  });

  const forwardSignal = (signal) => {
    if (!child.killed) {
      child.kill(signal);
    }
  };
  process.on("SIGINT", () => forwardSignal("SIGINT"));
  process.on("SIGTERM", () => forwardSignal("SIGTERM"));

  child.on("exit", (code) => {
    process.exit(code ?? 0);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
