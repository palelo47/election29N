# Cómo actualizar datos históricos, geometrías, colores y simulación

Esta guía cubre las cuatro tareas de mantenimiento de datos estáticos del proyecto. Todas se ejecutan en local dentro de un worktree de tarea (`scripts/wt.ps1 start <ID>`) y sus salidas quedan versionadas en el repo para que la app no dependa de terceros durante la noche electoral.

---

## 1. Regenerar o añadir convocatorias históricas

Los históricos procesados viven en `data/static/historico/` y siguen el contrato cerrado en [`src/lib/historico/types.ts`](../../src/lib/historico/types.ts) (validado por Zod en `src/lib/historico/schemas.ts`):

- `data/static/historico/index.json`: índice ordenado (más reciente → más antigua) para el selector de `/historico`.
- `data/static/historico/linajes.json`: catálogo versionado de rebrandings, alianzas y equivalencias con las agrupaciones del 29N 2026 (`11-26`), con `ordenHemiciclo`.
- `data/static/historico/<MM-AA>.json`: resultados nacionales (incluidos `censo`, `mesas` cuando aplica, `votosCandidaturas`, `votosValidos`, `votosBlancos`, `votosNulos`, `abstencion`, `participacion`), las 52 circunscripciones y la serie `evolucion` (con `origen` explícito: `reconstruida_municipal`, `real` o `no_disponible`).

### Regenerar todas las convocatorias (`2011`–`2023`)

```powershell
npm run data:historico
```

- **`07-23` (23J 2023):** lee `escrutinioAnt` de la muestra oficial 29N (`data/samples/29n/`). Si colocas los ficheros `.DAT` descomprimidos de Infoelectoral en `data/raw/infoelectoral/02202307_MUNI/` (`03022307.DAT`, `05022307.DAT`, `06022307.DAT`, `07022307.DAT`), calcula automáticamente la evolución `reconstruida_municipal`; si no existen, marca `origen: "no_disponible"`.
- **`11-19`, `04-19`, `06-16`, `12-15`, `11-11`:** lee los `.DAT` oficiales (`03`, `05`, `06`, `07`, `08`) desde `data/raw/infoelectoral/02AAAAMM_MUNI/` (descargándolos automáticamente del mirror público de Infoelectoral si no están en local) y reconstruye la serie de evolución con los votos reales de los ~8.131 municipios ordenados por tamaño de escrutinio (con retraso horario de Canarias) + D'Hondt por provincia.
- Opciones útiles:
  - `npm run data:historico -- --offline` (no descarga nada; falla si falta algún `.DAT` en `data/raw/infoelectoral/`).
  - `npm run data:historico -- --only 11-19` (regenera solo una convocatoria más `index.json` y `linajes.json`).
- Los ficheros crudos de `data/raw/` están ignorados en `.gitignore`: solo se versionan los JSON normalizados en `data/static/historico/`.

### Añadir una convocatoria nueva (p. ej. `2008` o `11-26` tras el 29N)

1. Añade la entrada en `CONVOCATORIAS` dentro de `scripts/build-historico.mjs` (y sus mapeos en `LINAJES_BASE` si hay alguna marca histórica nueva).
2. Ejecuta `npm run data:historico`. El script valida automáticamente **52 circunscripciones**, **350 escaños exactos** y que todos los `partidoId` tengan linaje en `linajes.json`.
3. Ejecuta `npm test` y `npm run build` (`src/lib/historico/loader.test.ts` valida el esquema Zod, los 350 escaños, el cuadre al 100 % de las series de evolución y el endpoint `/api/historico/[convocatoria]`).

---

## 2. Regenerar las geometrías del mapa

Los mapas coropléticos usan TopoJSON estáticos en `data/static/maps/` (ver [ADR 0003](../adr/0003-mapa.md)), cuyos `id` coinciden directamente con los `scopeId` de la API oficial:

- `data/static/maps/espana-circunscripciones.topojson` (España por circunscripciones, ~259 KB, con Canarias recolocada).
- `data/static/maps/espana-provincias.topojson` (España por provincias).
- `data/static/maps/provincias/<scopeId>.topojson` (municipios de cada provincia, 1–143 KB).
- `data/static/maps/manifest.json` (índice oficial).

### Comandos

Desde las muestras locales ya descargadas en `data/samples/29n/`:

```powershell
npm run data:maps -- --from-samples
```

Desde la web oficial (requiere acceso de red a `resultados.29neleccionesgenerales.es`):

```powershell
npm run data:maps -- --from-official
```

El script valida que cada fichero descargado sea un JSON con `"type": "Topology"` y `objects` no vacío.

### Plan B y atribución

- Citar siempre la fuente en el pie del mapa: **"Fuente: Ministerio del Interior"**.
- Si los TopoJSON oficiales dejaran de estar disponibles, usar las geometrías de **CNIG/IGN** (licencia CC BY 4.0) o el paquete `es-atlas`, manteniendo el mapeo por código INE (`codigo` de provincia/municipio).

---

## 3. Cambiar colores de partidos

Existe un **único punto centralizado** para los colores de partido: [`src/lib/partidos/colores.ts`](../../src/lib/partidos/colores.ts).

1. **Origen base:** la app toma el color oficial de `getPartidosColorAgrup` por `agrupacion`.
2. **Sustituir un color concreto:** añade o edita una entrada en `AJUSTES_COLOR` usando la clave `agrupacion` del catálogo (p. ej. `"7": "#0055a4"`).
3. **Contraste automático:** `colorPartido(agrupacion, colorOficial, tema)` ajusta lo mínimo necesario para cumplir un contraste mínimo de **3:1** (WCAG 1.4.11) sobre `--surface` en tema claro (`#ffffff`) y oscuro (`#191919`). No hace falta calcular variantes claro/oscuro a mano.
4. **Verificación:**
   - Ejecuta `npm test` (cubre `src/lib/partidos/colores.test.ts`).
   - Arranca `npm run dev` y revisa la página `/muestra` en tema claro y oscuro, y en ancho móvil.

---

## 4. Preparar una nueva grabación para el modo simulación

El modo simulación (`src/lib/sources/simulator.ts`) reproduce un escrutinio completo desde las **21:00** (0 %) hasta el **100 %** usando las muestras locales de `data/samples/29n/` y calculando el reparto D'Hondt en vivo (`src/lib/electoral/dhondt.ts`).

### Ficheros que consume la simulación

| Fichero en `data/samples/29n/` | Para qué se usa |
|---|---|
| `getPartidosColorAgrup.json` | Siglas, nombres, colores y agrupaciones territoriales |
| `getScopeData-espana-noche-provincias.json` | Resultados base de las 52 circunscripciones (total 350 escaños) |
| `getScopeData-alava-noche-municipios.json` | Detalle municipal simulado para Álava (`000000000000000000000082`) |

### Cómo actualizar la grabación con datos nuevos

1. Descarga las respuestas JSON reales de los endpoints descritos en [data-sources.md](../architecture/data-sources.md#1-resultados-en-directo-api-de-la-web-oficial) y sustitúyelas en `data/samples/29n/` manteniendo los mismos nombres de fichero (o añade una nueva provincia municipal en `simulator.ts` si quieres simular sus municipios).
2. Comprueba que los esquemas Zod y los tests siguen pasando:

```powershell
npm test
```

### Variables de entorno para ejecutar y probar la simulación en local

```powershell
$env:ELECTION_SIMULATION = "true"
$env:SIMULATION_SPEED = "120"      # velocidad (60 = noche de 3,5 h en 3,5 min; 120 = 1 min 45 s)
$env:SIMULATION_POLL_MS = "2000"   # intervalo de refresco del cliente en ms
npm run dev
```

También puedes saltar a un porcentaje concreto en modo simulación añadiendo `?simProgress=0`, `?simProgress=45` o `?simProgress=100` a `/api/live/estado`, `/api/live/resumen` o `/api/live/ambito/<scopeId>`.
