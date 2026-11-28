# Ramas, PRs y despliegues

Guía corta del día a día para trabajar con Git, Pull Requests y despliegues en Vercel.

---

## 1. Modelo de ramas

| Rama | Rol | Despliegue en Vercel (`election29n`) |
|---|---|---|
| `dev` | Integración (rama por defecto) | **Preview** (`dev`, cuando `vercel.json` tiene despliegues activos) |
| `prod` | Producción | **Production** (`https://election29n.vercel.app`) |
| `task/<ID>` | Rama temporal de una tarea (p. ej. `task/DG-04`) | No despliega |

Reglas básicas:
- La carpeta principal (`E:\Election Night 28N`) se mantiene **siempre en `dev`**; nunca cambies de rama ahí (ver [flujo-multiagente.md](flujo-multiagente.md)).
- Nunca se hace push directo a `prod`.

---

## 2. Crear una rama de trabajo (worktree)

Cada tarea se desarrolla en su propio worktree aislado a partir de `dev`:

```powershell
powershell -ExecutionPolicy Bypass -File "E:/Election Night 28N/scripts/wt.ps1" start <ID>
```

Esto crea `E:\e29n-wt\<ID>` en la rama `task/<ID>` y copia `.env.local` si existe. Haz ahí todos los cambios, pruebas y commits.

---

## 3. Integrar cambios en `dev`

Antes de integrar, comprueba en tu worktree que pasan los mismos checks que exige CI (`.github/workflows/ci.yml`):

```powershell
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

Hay dos formas de llevar `task/<ID>` a `dev`:

- **Trabajo multiagente en tiempo real (este PC):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File "E:/Election Night 28N/scripts/wt.ps1" merge <ID>
  ```
  Adquiere un lock atómico, hace `merge --no-ff` en `dev`, sube `origin/dev` y elimina el worktree y la rama local.
- **Via Pull Request en GitHub:**
  ```powershell
  git push -u origin task/<ID>
  ```
  Abre el PR contra `dev` (usa automáticamente `.github/PULL_REQUEST_TEMPLATE.md`) y espera a que el workflow de CI en GitHub Actions esté en verde antes de fusionar.

---

## 4. Dónde ver la preview y producción

- **Panel de despliegues:** `https://vercel.com/srmisco-s-projects/election29n/deployments`
- **Producción (`prod`):** `https://election29n.vercel.app`
- **Estado interno y salud de datos:** `/estado` (en dev o en prod)
- **Control de despliegues (`vercel.json`):**
  - Mientras los despliegues están pausados (`IN-09`), `vercel.json` tiene `"deploymentEnabled": false`.
  - Cuando están activos (`IN-10`), `vercel.json` usa `{ "**": false, "dev": true, "prod": true }`, de modo que solo `dev` y `prod` despliegan automáticamente.

> **Vercel Hobby + repo privado:** la integración Git solo despliega commits/merges hechos por el propietario de la cuenta (`palelo47` / `srmisco-8747`).

---

## 5. Hacer un release a `prod`

1. Ejecuta la comprobación previa:
   ```powershell
   powershell -ExecutionPolicy Bypass -File "E:/Election Night 28N/scripts/release-check.ps1"
   ```
2. Abre el PR de `dev` a `prod` con la plantilla de release:
   `https://github.com/palelo47/election29N/compare/prod...dev?expand=1&template=release.md`
3. Completa el checklist (CI verde, probado en `dev`, variables en Production, sin conflictos en Redis).
4. Fusiona con **Create a merge commit** (nunca *squash*) y comprueba `/` y `/estado` en producción.

El procedimiento completo y la política de congelación del 29N están en [release-y-rollback.md](release-y-rollback.md).

---

## 6. Hacer rollback si falla producción

1. **Inmediato (< 30 s) con *Instant Rollback* de Vercel:**
   - Dashboard → `election29n` → **Deployments** → `⋯` en el último despliegue sano de Production → **Instant Rollback**, o:
   ```powershell
   vercel rollback --scope srmisco-s-projects
   ```
2. **En Git (para dejar `prod` limpio):** crea un worktree desde `origin/prod`, ejecuta `git revert -m 1 HEAD --no-edit` sobre el merge commit problemático, sube la rama y fusiona el PR de revert en `prod` (detalle paso a paso en [release-y-rollback.md](release-y-rollback.md#3-procedimiento-de-rollback)).
