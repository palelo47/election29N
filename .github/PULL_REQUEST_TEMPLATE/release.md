## Release `dev` → `prod`

- **Fecha / hora:**
- **Responsable del merge:**

### Checklist previo al merge

- [ ] CI en verde en el último commit de `dev` (`lint`, `typecheck`, `test`, `build`).
- [ ] Probado en entorno `dev` (o en local contra build de producción): `/`, `/pactometro`, `/historico`, `/mapa`, `/porras/<id>`, `/porras/admin`, `/estado` (en local: `npx playwright test e2e/recorrido.spec.ts`).
- [ ] Variables de entorno nuevas o modificadas ya creadas en **Vercel → Production** (`LIVE_SOURCE`, `LIVE_POLL_MS`, `KV_REST_API_*`).
- [ ] Revisadas migraciones o cambios de formato en claves Redis (si aplica).
- [ ] `vercel.json` en el estado deseado (`deploymentEnabled` activado si procede desplegar; ver `IN-10`).
- [ ] Fuera de ventana de congelación de cambios (o hotfix crítico aprobado).

### Plan de rollback

- **Despliegue estable anterior en Vercel:** <!-- URL o ID del despliegue previo -->
- **Rollback inmediato (< 30 s):** Vercel Dashboard → `election29n` → Deployments → `⋯` → **Instant Rollback** (o `vercel rollback --scope srmisco-s-projects`).
- **Rollback en Git (si hace falta):** `git revert -m 1 <merge-commit-sha>` en `prod`.
