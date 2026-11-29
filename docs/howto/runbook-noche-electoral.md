# Runbook de la noche electoral — Generales 29N (29/11/2026)

Checklist operativa para el día D, organizada en torno a las **21:00 (Europe/Madrid)**, cuando cierran los colegios de Canarias y comienzan los resultados provisionales.

Enlaces clave para tener abiertos en pestañas fijas:
- **Producción:** `https://election29n.vercel.app`
- **Estado interno (salud + umbrales):** `https://election29n.vercel.app/estado` y `GET /api/estado-interno`
- **Vercel Usage (cuotas Hobby):** `https://vercel.com/srmisco-s-projects/election29n/usage`
- **Vercel Function Logs:** `https://vercel.com/srmisco-s-projects/election29n/logs`
- **Vercel Deployments (Instant Rollback):** `https://vercel.com/srmisco-s-projects/election29n/deployments`
- **Vercel Web Analytics:** `https://vercel.com/srmisco-s-projects/election29n/analytics`
- **Upstash Redis Console:** `https://console.upstash.com/`

---

## 1. Antes de las 21:00 (preparación)

### 17:00 – 18:00 · Ensayo general con modo simulación

- [ ] Ejecutar el ensayo automatizado (en local o contra el entorno objetivo):
  ```powershell
  powershell -ExecutionPolicy Bypass -File "E:/Election Night 28N/scripts/dress-rehearsal.ps1"
  ```
- [ ] Comprobar en `prod` (o en la preview de `dev` antes del último release) con `LIVE_SOURCE=simulacion`:
  - `/api/live/estado` responde HTTP 200 con `modo: "simulacion"`.
  - `/api/live/resumen?simProgress=0` muestra `0 %` escrutado y `0` escaños.
  - `/api/live/resumen?simProgress=50` muestra escrutinio intermedio con reparto D'Hondt activo.
  - `/api/live/resumen?simProgress=100` converge a `100 %` y `350` escaños exactos (PP 137, PSOE 121, VOX 33, SUMAR 31…).
  - Las secciones públicas (`/`, `/pactometro`, `/historico`), una porra (`/porras/<id>`), `/porras/admin` y `/estado` cargan bien en móvil y en tema claro/oscuro. En local lo comprueba `npx playwright test e2e/recorrido.spec.ts`.
- [ ] Verificar el acceso real desde Vercel a la API oficial (`resultados.29neleccionesgenerales.es`): `/estado` en `directo` con `stale: false` y sin `error`. Comprobado el 28/11 desde la preview de `dev` (región `iad1`). El CloudFront oficial filtra por **User-Agent**: da `403` al de Node y a curl; la app manda uno de navegador y reintenta con el de Chrome (G-02). Si vuelve a dar `403`, ver la tabla de incidencias.

### 18:00 · Último release planificado (ver [release-y-rollback.md](release-y-rollback.md))

- [ ] Lanzar el último release normal `dev → prod` (`scripts/release-check.ps1` + PR con plantilla `release.md`).
- [ ] Anotar el ID/URL del despliegue estable de producción para *Instant Rollback*.
- [ ] Sin congelación (eliminada el 29/11 a las 19:30): se puede seguir haciendo releases durante la noche, siempre probados en `dev`.

### 19:00 – 19:30 · Apagado de simulación y revisión de cuotas

- [ ] **Apagar la simulación en Production:** en Vercel → Settings → Environment Variables (`Production`), fijar:
  - `LIVE_SOURCE=api`
  - `LIVE_POLL_MS=30000`
  - Comprobar que `ELECTION_SIMULATION` no está activa (`false` o eliminada).
  - Comprobar que `PORRAS_RESULTADO_SIMULADO` no está en Production (de todos modos se ignora allí). En `/porras/admin` → «Seguir», no debe salir la insignia «Resultados simulados».
- [ ] Redesplegar Production (o verificar el despliegue tras cambiar variables) y abrir `/estado`:
  - Confirmar `modo: directo` (no `simulacion`).
  - Confirmar `Almacenamiento: Upstash Redis (Credenciales REST activas)`.
  - Confirmar que `/api/live/estado` responde HTTP 200 (`abierto: false` antes de las 21:00).
- [ ] **Revisar margen del free tier:**
  - Vercel Usage: anotar Edge Requests, Fast Data Transfer, invocaciones y CPU consumidos del mes. Si ya se supera el 40 % antes de empezar, fijar `config:pollMs = 60000` en Redis desde el inicio.
  - Upstash Console: comprobar comandos mensuales consumidos (< 500 k) y memoria (< 256 MB).

### 20:00 · Cierre de colegios en la península y cierre de la porra

- [ ] A las **20:01 Europe/Madrid** (`19:01Z`), comprobar que el servidor rechaza apuestas nuevas y ediciones en la porra (la hora de cierre `2026-11-29T19:00:00Z` se aplica en servidor, nunca con el reloj del navegador).
- [ ] Comprobar que la portada muestra la pantalla de espera previa a las 21:00 sin errores en consola ni en Vercel Logs.

---

## 2. De 21:00 al final del escrutinio (operación en directo)

### Qué vigilar cada 10–15 minutos

1. **`/estado` (`/api/estado-interno`):**
   - `salud` debe mantenerse en `ok`.
   - `actualizadoEn` debe avanzar regularmente y `stale` debe ser `false`.
   - `error` debe ser `null`.
2. **Vercel Usage (`election29n/usage`):**
   - Vigilar especialmente **Edge Requests** (es el límite más estrecho de Hobby: ~1 M/mes; ~280 peticiones/sesión a 30 s).
3. **Vercel Function Logs (`election29n/logs`):**
   - Buscar eventos estructurados `"level":"warn"` (`live.resumen.stale_fallback`) o `"level":"error"` (`live.resumen.failed_no_cache`).
4. **Upstash Console:**
   - Confirmar latencia baja y comandos muy por debajo del umbral de aviso (300 k/mes).

### Qué hacer ante incidencias

| Incidencia | Síntoma | Acción inmediata |
|---|---|---|
| **La fuente oficial se retrasa** | Son > 21:05 y `porcEscrutado` sigue en `0 %`, sin errores HTTP | No tocar `prod`. Verificar directamente `resultados.29neleccionesgenerales.es/backend-difu/web/getConfig` en el navegador. El dashboard mostrará la espera con normalidad hasta que Interior publique el primer envío. |
| **La fuente oficial cae (5xx / timeout) o cambia de formato** | `/estado` pasa a `degradado`, `stale: true` y aparecen logs `live.resumen.stale_fallback` | La app sirve automáticamente el **último dato bueno** guardado en Redis con aviso "Sin actualizar desde HH:MM". Revisar el mensaje de error en `/estado` y Vercel Logs; si es un corte temporal de Interior, esperar a que recupere sola. |
| **CloudFront bloquea Vercel (HTTP 403)** | `error` contiene `HTTP 403` en todos los intentos desde Vercel | 1) Comprobar en el navegador que la web oficial funciona. 2) Si el **Plan B** no está ya corriendo (ver abajo), arrancarlo: con él, Vercel sirve los datos que escribe el PC como datos al día, sin redesplegar. 3) Probar otro User-Agent: variable `OFFICIAL_API_USER_AGENT` en Vercel y redesplegar. |
| **La API oficial cae para todos (también desde el PC)** | `/estado` muestra «respaldo de RTVE» como origen | Automático: si nadie ha escrito en Redis en los últimos 2 min, el resumen del Congreso sale del `mapa.json` público de RTVE (España + 52 circunscripciones, sin municipios). No retrocede nunca a un dato menos escrutado que el guardado. Se apaga con `LIVE_RESPALDO_RTVE=false` en Vercel. |
| **Desafío anti-bots de AWS WAF** (pasó a las 21:00 del 29N) | La API oficial responde `202` vacío con `x-amzn-waf-action: challenge`; `/estado` dice «desafío anti-bots (AWS WAF)» | Arrancar `scripts/waf-proxy.mjs` en el PC (ver Plan B): saca el `aws-waf-token` con Chromium y lo deja en Redis (`config:wafToken`); Vercel lo usa en ≤ 30 s sin redesplegar (vale desde sus IP). El Plan B lee a través del proxy. El desafío salta en los picos de tráfico y luego se quita solo. |
| **Edge Requests > 60 % del límite mensual** | Panel Vercel Usage supera ~600 k Edge Requests | **En caliente, sin redesplegar:** en Upstash Redis fijar `SET config:pollMs 60000`. Los navegadores adoptan el nuevo intervalo de 60 s en el siguiente ciclo de `/api/live/estado` (duplica la capacidad a ~6.000 sesiones). |
| **Edge Requests > 80 % del límite mensual** | Panel Vercel Usage supera ~800 k Edge Requests | En Upstash Redis fijar `SET config:pollMs 120000` (polling cada 2 min). Revisar que las respuestas de `/api/live/resumen` siguen siendo `HIT` en la CDN (`s-maxage=30`). |
| **Fallo grave tras un cambio en `prod`** | Errores 500 generalizados o UI rota | Ejecutar **Instant Rollback** en Vercel (< 30 s): `election29n → Deployments → ⋯ → Instant Rollback` (o `vercel rollback --scope srmisco-s-projects`). Después aplicar `git revert -m 1` si hace falta (ver [release-y-rollback.md](release-y-rollback.md)). |

### Plan B: ingesta desde un PC (reserva activa)

Desde las 20:00 del 29N corre en el PC de la noche como **reserva activa**: lee la fuente oficial con la IP de casa y escribe en el Redis de producción (`live:meta.origen = "pc"`). Si Vercel deja de llegar a la fuente, la web sigue al día sin hacer nada.

```powershell
# Una vez: worktree con el código de prod y las variables de Production
git worktree add --detach E:/e29n-wt/planb origin/prod
cd E:/e29n-wt/planb; npm ci; Copy-Item -Recurse "E:/Election Night 28N/.vercel" .
vercel env pull .env.plan-b.local --environment production --scope srmisco-s-projects
# Proxy del desafío AWS WAF (deja el token en Redis para Vercel) y Plan B a través de él
Start-Process node -ArgumentList "scripts/waf-proxy.mjs --port 3300 --env-file .env.plan-b.local --token-file $env:TEMP\waf-token.txt"
$env:OFFICIAL_API_BASE_URL = "http://localhost:3300"
# Arrancar (compila, levanta la app en :3200 y refresca cada 30 s; Ctrl+C para parar)
node scripts/plan-b-ingesta.mjs --env-file .env.plan-b.local
```

Cada línea del log dice el % escrutado; `⚠ STALE` significa que el PC tampoco llega a la fuente (entonces entra el respaldo de RTVE). Tras cada release a `prod`, actualizar el worktree (`git checkout --detach origin/prod`) y relanzar.


---

## 3. Después del escrutinio (cierre de la noche)

Cuando el escrutinio supere el **99,5 % – 100 %** y los escaños queden estabilizados:

- [ ] **Ranking final de la porra:**
  - En `/porras/admin`, en cada porra: «Seguir» → «Finalizar porra» → «Sí, finalizar». Congela el resultado y la clasificación («Resultados finales») y no se puede deshacer, así que hazlo con el escrutinio estabilizado.
  - Exportar una copia de respaldo de las claves `porras:*` desde Upstash Redis (para conservar el histórico de apuestas y ganadores).
- [ ] **Ralentizar / apagar la ingesta en directo:**
  - En Upstash Redis subir `SET config:pollMs 300000` (5 min) o desactivar el polling activo al día siguiente para evitar consumo innecesario de Edge Requests residuales.
- [ ] **Foto final de los resultados (conservar 29N en el histórico):**
  1. Guardar las respuestas finales de la API (`getScopeData/.../1/1/30` y `getPartidosColorAgrup.json`) en `data/samples/29n-final/`.
  2. Generar el fichero histórico `data/static/historico/11-26.json` siguiendo [datos-y-geometrias.md](datos-y-geometrias.md):
     ```powershell
     npm run data:historico -- `
       --from-api-sample data/samples/29n-final/getScopeData-espana-noche-provincias.json `
       --partidos data/samples/29n-final/getPartidosColorAgrup.json `
       --convocatoria 11-26 `
       --fecha 2026-11-29 `
       --titulo "Generales 29N 2026" `
       --use-current `
       --source pro
     ```
  3. Hacer un breve post-mortem en Kanvas con consumo real de Vercel Hobby y Upstash frente a las estimaciones de ADR 0004/0005.
