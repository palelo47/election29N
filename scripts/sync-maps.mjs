#!/usr/bin/env node
/**
 * Sincroniza las geometrías TopoJSON oficiales en `data/static/maps/`.
 *
 * Modos:
 *   - `node scripts/sync-maps.mjs --from-samples`
 *       Copia y valida los TopoJSON ya descargados en `data/samples/29n/`.
 *   - `node scripts/sync-maps.mjs --from-official`
 *       Descarga el manifiesto y los mapas nacionales + municipales por provincia desde
 *       `https://resultados.29neleccionesgenerales.es/shared-assets/maps/`.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const OFFICIAL_MAPS_BASE = "https://resultados.29neleccionesgenerales.es/shared-assets/maps";
const SAMPLES_DIR = path.join(process.cwd(), "data", "samples", "29n");
const STATIC_MAPS_DIR = path.join(process.cwd(), "data", "static", "maps");

function assertValidTopoJson(filePath) {
  const parsed = JSON.parse(readFileSync(filePath, "utf8"));
  if (parsed.type !== "Topology" || !parsed.objects) {
    throw new Error(`El fichero ${filePath} no es un TopoJSON válido (falta type="Topology").`);
  }
  return Object.keys(parsed.objects);
}

function syncFromSamples() {
  mkdirSync(STATIC_MAPS_DIR, { recursive: true });
  mkdirSync(path.join(STATIC_MAPS_DIR, "provincias"), { recursive: true });

  const copies = [
    ["maps-manifest.json", "manifest.json", false],
    ["map-espana-circunscripciones.topojson", "espana-circunscripciones.topojson", true],
    ["map-espana-provincias.topojson", "espana-provincias.topojson", true],
    [
      "map-provincia-000000000000000000000082-municipios.topojson",
      path.join("provincias", "000000000000000000000082.topojson"),
      true,
    ],
  ];

  for (const [srcName, dstName, isTopo] of copies) {
    const src = path.join(SAMPLES_DIR, srcName);
    const dst = path.join(STATIC_MAPS_DIR, dstName);
    copyFileSync(src, dst);
    if (isTopo) {
      const objects = assertValidTopoJson(dst);
      console.log(`OK ${dstName} (objetos: ${objects.join(", ")})`);
    } else {
      console.log(`OK ${dstName}`);
    }
  }
}

// El CloudFront oficial responde 403 al User-Agent por defecto de Node.
const FETCH_OPTS = { headers: { "User-Agent": "Mozilla/5.0 (compatible; ElectionNight29N/1.0)" } };

async function syncFromOfficial() {
  mkdirSync(STATIC_MAPS_DIR, { recursive: true });
  mkdirSync(path.join(STATIC_MAPS_DIR, "provincias"), { recursive: true });

  const manifestRes = await fetch(`${OFFICIAL_MAPS_BASE}/manifest.json`, FETCH_OPTS);
  if (!manifestRes.ok) {
    throw new Error(`No se pudo descargar manifest.json (HTTP ${manifestRes.status})`);
  }
  const manifestText = await manifestRes.text();
  writeFileSync(path.join(STATIC_MAPS_DIR, "manifest.json"), manifestText, "utf8");

  const downloads = [
    ["1/00000000000000000000000b/circunscripciones.topojson", "espana-circunscripciones.topojson"],
    ["1/00000000000000000000000b/30.topojson", "espana-provincias.topojson"],
  ];

  for (const [remotePath, localName] of downloads) {
    const res = await fetch(`${OFFICIAL_MAPS_BASE}/${remotePath}`, FETCH_OPTS);
    if (!res.ok) {
      throw new Error(`Error descargando ${remotePath}: HTTP ${res.status}`);
    }
    const dst = path.join(STATIC_MAPS_DIR, localName);
    writeFileSync(dst, await res.text(), "utf8");
    const objects = assertValidTopoJson(dst);
    console.log(`Descargado ${localName} (objetos: ${objects.join(", ")})`);
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has("--from-official")) {
    await syncFromOfficial();
    return;
  }
  if (args.has("--from-samples")) {
    syncFromSamples();
    return;
  }

  console.error("Uso: node scripts/sync-maps.mjs --from-samples | --from-official");
  process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
