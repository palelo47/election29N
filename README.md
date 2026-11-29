# Election Night 29N

Dashboard en directo para la noche electoral de las elecciones generales del **29 de noviembre de 2026** (Congreso de los Diputados), centrado en los resultados a partir de las **21:00 (Europe/Madrid)**:

- **`/`** — Resultados: hemiciclo en directo, cifras del escrutinio y mapa de provincias con el detalle de cada una (`?provincia=28`)
- **`/pactometro`** — ¿Quién suma 176? Sí / Abst. / No por partido, pactos rápidos, enlace compartible y pantalla grande
- **`/historico`** — Generales de 2011 a 2023: hemiciclo, cifras y escaños según el voto escrutado (`?eleccion=11-19`)
- **`/mapa`** — Enlace antiguo: lleva a la portada (`/mapa/28` abre allí el detalle de Madrid)
- **`/porras/[id]`** — Formulario de una porra (enlace que comparte quien la organiza; se cierra a las 20:00 en servidor)
- **`/porras/admin`** — Administración de porras: crear, compartir, seguir la clasificación en directo y finalizar
- **`/muestra`** — Catálogo de componentes del sistema de diseño (tema claro/oscuro), sin enlace en la navegación
- **`/estado`** — Panel interno de observabilidad, salud de la ingesta y límites del plan gratuito, sin enlace en la navegación

---

## Requisitos

- **Node.js 22+** (incluye `npm`)
- **Git**
- *(Opcional)* **Python 3.8+** si quieres abrir el tablero Kanvas en local (`kanvas.py serve`)
- *(Opcional)* **Vercel CLI** (`npm i -g vercel`) si vas a descargar variables de entorno con `vercel env pull`

---

## Arrancar en local (menos de 5 minutos)

### Opción rápida: un solo comando con datos mock/históricos

Si quieres levantar toda la aplicación en local al instante con datos de simulación (escrutinio de 2023) y almacenamiento en memoria, sin copiar `.env.example` ni configurar credenciales:

```bash
npm run dev:mock
```

Abre <http://localhost:3000>. También puedes probar el build de producción en modo mock con `npm run start:mock` (acepta `--port <puerto>`, `--speed <factor>`, `--poll-ms <ms>` y `--skip-build`).

### Paso a paso (configuración manual)

### 1. Clonar e instalar dependencias

```bash
git clone https://github.com/palelo47/election29N.git
cd election29N
npm install
```

*(La rama por defecto es `dev`.)*

### 2. Configurar variables de entorno

Elige una de estas dos opciones:

- **Opción A — Rápida, sin credenciales (recomendada para empezar):** copia [`.env.example`](.env.example) a `.env.local`. Ya viene con el modo simulación activado y almacén en memoria (no requiere Redis):
  - En PowerShell (Windows):
    ```powershell
    Copy-Item .env.example .env.local
    ```
  - En bash/zsh (macOS/Linux):
    ```bash
    cp .env.example .env.local
    ```

- **Opción B — Con las variables del entorno Preview de Vercel:**
  ```bash
  vercel link --project election29n --scope srmisco-s-projects
  vercel env pull .env.local
  ```

### 3. Iniciar la aplicación

```bash
npm run dev
```

Abre <http://localhost:3000>. Verás la navegación entre las tres secciones (Resultados, Pactómetro e Históricos) y, si tienes el modo simulación activo, el escrutinio avanzando del `0 %` al `100 %` en la portada.

---

## Modo simulación (desarrollar sin elección en curso)

El modo simulación reproduce el escrutinio real de las generales de 2023 desde las **21:00** (`0 %`) hasta el **100 %** con arranque escalonado por circunscripción y reparto D'Hondt en vivo (350 escaños).

Se activa definiendo `LIVE_SOURCE=simulacion` (o `ELECTION_SIMULATION=true`) en `.env.local` o en la terminal:

```powershell
# PowerShell
$env:LIVE_SOURCE = "simulacion"
$env:SIMULATION_SPEED = "120"      # velocidad: 60 = 3,5 h en 3,5 min; 120 = 1 min 45 s
$env:SIMULATION_POLL_MS = "2000"   # refresco del cliente en ms
npm run dev
```

```bash
# bash/zsh
LIVE_SOURCE=simulacion SIMULATION_SPEED=120 SIMULATION_POLL_MS=2000 npm run dev
```

- **Saltar a un porcentaje exacto:** mientras la simulación está activa puedes consultar cualquier punto del escrutinio con `?simProgress=0`, `?simProgress=50` o `?simProgress=100` en `/api/live/estado`, `/api/live/resumen` o `/api/live/ambito/000000000000000000000082` (Álava con sus 51 municipios).
- **Cambiar a fuente oficial en directo:** pon `LIVE_SOURCE=api` (y asegúrate de que `ELECTION_SIMULATION` no esté a `true`).

### Variables de entorno

| Variable | Por defecto | Descripción |
|---|---|---|
| `LIVE_SOURCE` | `api` (`simulacion` en `.env.example`) | `simulacion` para reproducir 2023 o `api` para leer la API oficial del 29N |
| `ELECTION_SIMULATION` | *(sin definir)* | Override explícito (`true`/`false`) del modo simulación |
| `SIMULATION_SPEED` | `60` | Multiplicador de velocidad de la simulación (3,5 h simuladas) |
| `SIMULATION_POLL_MS` | `2000` | Intervalo de refresco en ms durante la simulación |
| `SIMULATION_START_ISO` | *(arranque del servidor)* | Hora real ISO de inicio de la simulación (opcional) |
| `LIVE_POLL_MS` | `30000` | Intervalo de polling en ms en modo directo (la clave Redis `config:pollMs` tiene prioridad) |
| `KV_REST_API_URL` | *(vacío → memoria)* | URL REST de Upstash Redis (en local sin definir usa almacén en memoria) |
| `KV_REST_API_TOKEN` | *(vacío → memoria)* | Token REST de Upstash Redis |
| `OFFICIAL_API_USER_AGENT` | *(uno de navegador)* | User-Agent para la API oficial: su CloudFront da `403` al de Node. Solo hace falta si vuelve el `403` |
| `PORRAS_ADMIN_CODE` | *(vacío; `mock-admin-29n` con `dev:mock`)* | Código de acceso a `/porras/admin` |
| `PORRAS_RESULTADO_SIMULADO` | *(sin definir)* | `true`: las porras usan resultados simulados aunque `LIVE_SOURCE=api` (nunca en producción) |

---

## Comandos habituales

| Comando | Qué hace |
|---|---|
| `npm run dev` | Arranca el servidor de desarrollo en <http://localhost:3000> |
| `npm run dev:mock` | Arranca en local con datos mock/simulación de 2023 y almacén en memoria (sin `.env.local`) |
| `npm run build` | Compila el build de producción de Next.js |
| `npm run start` | Sirve el build de producción compilado |
| `npm run start:mock` | Compila y sirve el build de producción en modo mock local |
| `npm test` | Ejecuta todos los tests unitarios (Vitest) |
| `npm run test:watch` | Vitest en modo observación |
| `npm run test:e2e` | Tests end-to-end con Playwright sobre `dev:mock`, incluido el recorrido completo `e2e/recorrido.spec.ts` (la primera vez ejecuta `npx playwright install chromium`) |
| `npm run typecheck` | Genera tipos de rutas Next.js y ejecuta `tsc --noEmit` |
| `npm run lint` | Ejecuta ESLint |
| `npm run format` | Formatea el código con Prettier |
| `npm run format:check` | Comprueba el formato sin modificar ficheros |
| `npm run data:historico` | Genera un fichero histórico normalizado en `data/static/historico/` |
| `npm run data:maps` | Sincroniza y valida los mapas TopoJSON en `data/static/maps/` |
| `npm run porras:ensayo -- <crear\|seguir\|finalizar\|todo>` | Ensayo de porras con capturas: crea 3 porras con 5-10 participantes, sigue la clasificación con resultados simulados y las finaliza (local con `dev:mock` o `ENSAYO_BASE_URL` del despliegue `dev`; detalle en la cabecera de `scripts/ensayo-porras.mjs`) |

---

## Estructura del proyecto

```text
src/
  app/            Rutas Next.js App Router (/, /pactometro, /historico, /mapa, /porras/*, /muestra, /estado, /api/*)
  components/     Navegación, tema claro/oscuro y sistema de diseño base
  features/       Lógica y vistas de cada sección (portada, pactometro, historico, mapa, porra, porras, estado)
  lib/
    electoral/    Dominio puro: tipos, D'Hondt, mayorías y coaliciones
    sources/      Cliente de la API oficial 29N, normalización, fallback y simulador
    observability/ Logs estructurados y estado interno / umbrales free tier
    partidos/     Colores centralizados con contraste WCAG
data/
  samples/29n/    Muestras reales de la API oficial (tests y modo simulación)
  static/         Históricos y geometrías TopoJSON procesados
docs/             Arquitectura, ADRs y guías operativas
scripts/          Utilidades de worktrees, datos, release y ensayo general
```

---

## Documentación

- [Arquitectura del proyecto](docs/architecture/README.md)
- [Fuentes de datos](docs/architecture/data-sources.md) y [modelo de datos](docs/architecture/data-model.md)
- [Tablero Kanvas y convenciones de tickets](docs/howto/kanvas.md)
- [Ramas, PRs y despliegues](docs/howto/git-y-despliegues.md)
- [Flujo de release (`dev` → `prod`) y rollback](docs/howto/release-y-rollback.md)
- [Flujo multiagente con worktrees](docs/howto/flujo-multiagente.md)
- [Actualizar datos históricos, geometrías, colores y simulación](docs/howto/datos-y-geometrias.md)
- [Modificar el diseño en Claude (sistema de diseño)](docs/howto/claude-design.md)
- [Runbook de la noche electoral (29N)](docs/howto/runbook-noche-electoral.md)
