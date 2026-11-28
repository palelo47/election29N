#!/usr/bin/env node
/**
 * Genera un fichero histórico normalizado en `data/static/historico/<convocatoria>.json`
 * y actualiza `data/static/historico/index.json`.
 *
 * Uso (desde muestras de la API oficial 29N):
 *   node scripts/build-historico.mjs \
 *     --from-api-sample data/samples/29n/getScopeData-espana-noche-provincias.json \
 *     --partidos data/samples/29n/getPartidosColorAgrup.json \
 *     --convocatoria 07-23 \
 *     --fecha 2023-07-23 \
 *     --titulo "Generales 23J 2023"
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const DEFAULT_COLOR = "#64748b";
const HISTORICO_DIR = path.join(process.cwd(), "data", "static", "historico");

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

function clampPercent(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value * 100) / 100));
}

function readNum(pair, field) {
  if (!pair || typeof pair !== "object") return 0;
  const n = pair[field];
  return Number.isFinite(n) ? n : 0;
}

function buildCatalogo(rawPartidos, eleccionCode, convocatoria) {
  const eleccion = rawPartidos.elecciones.find((e) => e.eleccion === eleccionCode);
  const bloque = eleccion?.convocatoria?.[convocatoria]?.partidos ?? {};
  const porCodigo = {};
  const porAgrupacion = {};

  for (const [codigo, info] of Object.entries(bloque)) {
    porCodigo[codigo] = {
      codigo,
      agrupacion: info.agrupacion,
      siglas: info.siglas,
      nombre: info.nombre,
      color: info.color || DEFAULT_COLOR,
    };
    if (!porAgrupacion[info.agrupacion] || codigo === info.agrupacion) {
      porAgrupacion[info.agrupacion] = {
        siglas: info.siglas,
        nombre: info.nombre,
        color: info.color || DEFAULT_COLOR,
      };
    }
  }
  return { porCodigo, porAgrupacion };
}

function normalizeBlock(raw, catalogo, field) {
  const votosValidos = readNum(raw.votosValidos, field);
  const votosBlancos = readNum(raw.votosBlancos, field);
  const votosNulos = readNum(raw.votosNulos, field);
  const abstencion = readNum(raw.abstencion, field);
  const participacion = clampPercent(readNum(raw.participacion, field));
  const porcEscrutado = clampPercent(readNum(raw.porcMesasEscrutadas, field));

  const grouped = new Map();
  for (const p of raw.partidos ?? []) {
    const codigo = String(p.codigo);
    const agrupacion = catalogo.porCodigo[codigo]?.agrupacion ?? codigo;
    const votos = readNum(p.votos, field);
    const escanos = readNum(p.cargos, field);
    const prev = grouped.get(agrupacion);
    if (!prev) {
      grouped.set(agrupacion, { codigo, votos, escanos });
    } else {
      prev.votos += votos;
      prev.escanos += escanos;
      if (codigo === agrupacion) prev.codigo = codigo;
    }
  }

  const partidos = Array.from(grouped.entries())
    .map(([agrupacion, data]) => ({
      agrupacion,
      codigo: data.codigo,
      votos: data.votos,
      porcentaje: votosValidos > 0 ? clampPercent((data.votos / votosValidos) * 100) : 0,
      escanos: data.escanos,
    }))
    .sort((a, b) => b.escanos - a.escanos || b.votos - a.votos);

  return {
    porcEscrutado,
    participacion,
    votosValidos,
    votosBlancos,
    votosNulos,
    abstencion,
    partidos,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const samplePath = args["from-api-sample"];
  const partidosPath = args["partidos"] ?? "data/samples/29n/getPartidosColorAgrup.json";
  const convocatoria = args["convocatoria"];
  const fecha = args["fecha"];
  const titulo = args["titulo"] ?? `Generales ${convocatoria ?? ""}`.trim();
  const sourceField = args["source"] === "pro" ? "pro" : "def";
  const useCurrent = Boolean(args["use-current"]);

  if (!samplePath || !convocatoria || !fecha) {
    console.error(
      "Uso: node scripts/build-historico.mjs --from-api-sample <json> --convocatoria <MM-AA> --fecha <YYYY-MM-DD> [--titulo <texto>] [--partidos <json>] [--source def|pro] [--use-current]",
    );
    process.exit(1);
  }

  const rawScopeData = JSON.parse(readFileSync(path.resolve(samplePath), "utf8"));
  const rawPartidos = JSON.parse(readFileSync(path.resolve(partidosPath), "utf8"));
  const catalogo = buildCatalogo(rawPartidos, 2, convocatoria);

  const rawNacional = useCurrent
    ? rawScopeData.scope.escrutinio
    : rawScopeData.scope.escrutinioAnt?.[0];

  if (!rawNacional) {
    throw new Error("No se encontró el bloque de escrutinio esperado en el JSON de entrada.");
  }

  const nacional = normalizeBlock(rawNacional, catalogo, sourceField);
  const partidosMeta = {};
  for (const p of nacional.partidos) {
    partidosMeta[p.agrupacion] = catalogo.porAgrupacion[p.agrupacion] ?? {
      siglas: p.agrupacion,
      nombre: `Candidatura ${p.agrupacion}`,
      color: DEFAULT_COLOR,
    };
  }

  const circunscripciones = (rawScopeData.mapa ?? []).map((item) => {
    const rawProv = useCurrent
      ? item.escrutinio
      : (item.escrutinioAnt?.[0] ?? item.escrutinio?.escrutinioAnt?.[0]);
    const norm = rawProv
      ? normalizeBlock(rawProv, catalogo, sourceField)
      : {
          porcEscrutado: 0,
          participacion: 0,
          votosValidos: 0,
          votosBlancos: 0,
          votosNulos: 0,
          abstencion: 0,
          partidos: [],
        };

    const escanos = {};
    for (const p of norm.partidos) {
      if (p.escanos > 0) escanos[p.agrupacion] = p.escanos;
      if (!partidosMeta[p.agrupacion] && catalogo.porAgrupacion[p.agrupacion]) {
        partidosMeta[p.agrupacion] = catalogo.porAgrupacion[p.agrupacion];
      }
    }

    return {
      ambitoId: item.id.scopeId,
      codigo: item.codigo ?? "",
      nombre: item.nombre,
      votosValidos: norm.votosValidos,
      participacion: norm.participacion,
      ganador: norm.partidos[0]?.votos > 0 ? norm.partidos[0].agrupacion : null,
      escanos,
    };
  });

  const totalEscanos = nacional.partidos.reduce((sum, p) => sum + p.escanos, 0);
  if (totalEscanos !== 350) {
    throw new Error(
      `Validación fallida: los escaños nacionales suman ${totalEscanos}, esperados 350.`,
    );
  }

  const output = {
    eleccion: "congreso",
    convocatoria,
    fecha,
    titulo,
    fuente: "Ministerio del Interior (API oficial 29N / Infoelectoral)",
    generadoEn: new Date().toISOString(),
    nacional,
    circunscripciones,
    partidos: partidosMeta,
  };

  mkdirSync(HISTORICO_DIR, { recursive: true });
  const fileName = `${convocatoria}.json`;
  const outPath = path.join(HISTORICO_DIR, fileName);
  writeFileSync(outPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");

  const indexPath = path.join(HISTORICO_DIR, "index.json");
  let indexData = { convocatorias: [] };
  if (existsSync(indexPath)) {
    indexData = JSON.parse(readFileSync(indexPath, "utf8"));
  }

  const entry = {
    convocatoria,
    fecha,
    titulo,
    fichero: fileName,
    totalEscanos,
    circunscripciones: circunscripciones.length,
  };

  const filtered = (indexData.convocatorias ?? []).filter((c) => c.convocatoria !== convocatoria);
  filtered.push(entry);
  filtered.sort((a, b) => b.fecha.localeCompare(a.fecha));

  writeFileSync(indexPath, `${JSON.stringify({ convocatorias: filtered }, null, 2)}\n`, "utf8");

  console.log(
    `Generado ${path.relative(process.cwd(), outPath)} (${totalEscanos} escaños, ${circunscripciones.length} circunscripciones).`,
  );
  console.log(`Actualizado ${path.relative(process.cwd(), indexPath)}.`);
}

main();
