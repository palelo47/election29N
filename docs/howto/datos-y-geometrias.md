# Cómo actualizar datos históricos, geometrías, colores y simulación

Esta guía cubre las cuatro tareas de mantenimiento de datos estáticos del proyecto. Todas se ejecutan en local dentro de un worktree de tarea (`scripts/wt.ps1 start <ID>`) y sus salidas quedan versionadas en el repo para que la app no dependa de terceros durante la noche electoral.

---

## 1. Añadir una convocatoria histórica

Los históricos procesados viven en `data/static/historico/`:

- `data/static/historico/index.json`: índice ordenado de convocatorias disponibles.
- `data/static/historico/<MM-AA>.json`: resultados nacionales, las 52 circunscripciones y el catálogo de partidos agrupados (sin `partidoResto`, con validación automática de 350 escaños al Congreso).

### Opción A: desde un JSON de la API oficial (p. ej. `07-23` o una futura `11-26`)

1. Asegúrate de tener el snapshot provincial (`getScopeData/.../1/1/30`) y el catálogo de partidos (`getPartidosColorAgrup.json`) en `data/samples/29n/`.
2. Ejecuta el generador:

```powershell
npm run data:historico -- `
  --from-api-sample data/samples/29n/getScopeData-espana-noche-provincias.json `
  --partidos data/samples/29n/getPartidosColorAgrup.json `
  --convocatoria 07-23 `
  --fecha 2023-07-23 `
  --titulo "Generales 23J 2023"
```

- Por defecto lee `escrutinioAnt[0]` (valores definitivos `def`). Si quieres exportar el escrutinio principal de un JSON (por ejemplo, la foto final del 29N `11-26`), añade `--use-current` (y `--source pro` si aún son provisionales).
- El script valida que los escaños sumen **350**, genera `data/static/historico/<MM-AA>.json` y actualiza `data/static/historico/index.json`.

### Opción B: desde el área de descargas de Infoelectoral (`2019N`, `2019A`, `2016`…)

Cloudflare bloquea la descarga automatizada en Infoelectoral, así que el ZIP se descarga a mano:

1. Entra en <https://infoelectoral.interior.gob.es/es/elecciones-celebradas/area-de-descargas/>.
2. Descarga `02AAAAMM_MUNI.zip` (el prefijo `02` corresponde a Congreso; por ejemplo `02201911_MUNI.zip` para noviembre de 2019).
3. Guárdalo en `data/raw/infoelectoral/` (no hace falta subir los ZIP crudos si pesan demasiado; solo el JSON normalizado en `data/static/historico/`).
4. Convierte los ficheros de ancho fijo (`03` candidaturas, `07` totales por circunscripción y `08` votos por candidatura, formato documentado en el paquete R `infoelectoral`) al mismo esquema de `data/static/historico/07-23.json` y añade la entrada a `data/static/historico/index.json`.

### Comprobación tras añadir una convocatoria

- Verifica que el fichero existe en `data/static/historico/<MM-AA>.json` y figura en `index.json`.
- Comprueba que la suma de escaños nacionales y la suma de `escanos` en las 52 circunscripciones dan `350`.
- Ejecuta `npm test` y `npm run build`.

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
