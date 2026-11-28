#!/usr/bin/env node
/**
 * Genera los fixtures JSON estáticos del dashboard general (DS-03) en `data/samples/dashboard/`.
 * Uso: node scripts/build-dashboard-fixtures.mjs
 */
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SRC_DIR = path.resolve(process.cwd(), "src");

function resolveTsPath(basePath) {
  for (const candidate of [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
  ]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const resolved = resolveTsPath(path.join(SRC_DIR, specifier.slice(2)));
      if (resolved) return { url: resolved, shortCircuit: true };
    }
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith("file:")
    ) {
      const parentDir = path.dirname(
        new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
      );
      const resolved = resolveTsPath(path.resolve(parentDir, specifier));
      if (resolved) return { url: resolved, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { DASHBOARD_FIXTURE_SCENARIOS, generateAllDashboardFixtures } = await import(
  pathToFileURL(path.join(SRC_DIR, "lib", "sources", "dashboard-fixtures.ts")).href
);

const outDir = path.join(process.cwd(), "data", "samples", "dashboard");
mkdirSync(outDir, { recursive: true });

const fixtures = generateAllDashboardFixtures();
for (const [filename, payload] of Object.entries(fixtures)) {
  writeFileSync(path.join(outDir, filename), `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

const indexPayload = {
  escenarios: Object.entries(DASHBOARD_FIXTURE_SCENARIOS).map(([clave, meta]) => ({
    clave,
    ...meta,
  })),
};

writeFileSync(
  path.join(outDir, "index.json"),
  `${JSON.stringify(indexPayload, null, 2)}\n`,
  "utf8",
);
console.log(
  `Generados ${Object.keys(fixtures).length} fixtures en ${path.relative(process.cwd(), outDir)}.`,
);
