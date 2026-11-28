# Flujo de release (`dev` → `prod`) y rollback

Este procedimiento define cómo suben los cambios de `dev` a `prod`, cómo se revierte un despliegue si algo falla y cuándo se congelan los cambios antes de la noche electoral del **29/11/2026**.

---

## 1. Requisitos previos

- Todos los cambios integrados en `dev` pasan el workflow de CI (`.github/workflows/ci.yml`: `format:check`, `lint`, `typecheck`, `test`, `build`).
- Nunca se hacen commits ni pushes directos a `prod` desde máquinas locales ni desde agentes. A `prod` solo se llega mediante **Pull Request desde `dev`**.
- **Nota sobre Vercel Hobby y repo privado:** el merge del PR a `prod` debe hacerlo el propietario de la cuenta (`palelo47` / `srmisco-8747`) para que la integración Git de Vercel dispare el despliegue automático (cuando los despliegues estén activos tras `IN-10`).

---

## 2. Procedimiento de release (`dev` → `prod`)

### Paso 1: verificación previa en local

Ejecuta el script de comprobación antes de abrir el PR:

```powershell
powershell -ExecutionPolicy Bypass -File "E:/Election Night 28N/scripts/release-check.ps1"
```

El script comprueba que `dev` está al día con `origin/dev`, ejecuta `typecheck`, `lint`, `format:check`, `test` y `build`, lista los commits pendientes entre `prod` y `dev`, y muestra el enlace directo para abrir el PR con la plantilla de release.

### Paso 2: abrir PR `dev` → `prod` con el checklist

Abre el PR usando la plantilla de release:

```
https://github.com/palelo47/election29N/compare/prod...dev?expand=1&template=release.md
```

Completa el checklist corto:
1. CI en verde en el último commit de `dev`.
2. Probado en `dev` (`/`, `/pactometro`, `/historico`, `/mapa`, `/porras/<id>`, `/porras/admin`, `/estado`).
3. Variables de entorno nuevas ya configuradas en Vercel → Settings → Environment Variables (**Production**).
4. Sin cambios incompatibles en el esquema de Redis (porra y `live:*`).
5. Anotado el despliegue estable anterior de producción para rollback inmediato.

### Paso 3: merge y comprobación post-despliegue

1. Fusiona el PR con **Create a merge commit** (nunca *squash* ni *rebase*, para mantener la historia común entre `dev` y `prod` y poder revertir con `git revert -m 1`).
2. Comprueba en Vercel (`election29n → Deployments`) que el despliegue de Production pasa a **Ready**.
3. Verifica en producción:
   - `GET https://election29n.vercel.app/` (carga principal)
   - `GET https://election29n.vercel.app/estado` (salud `ok` o `simulacion` según corresponda, sin errores)
   - `GET https://election29n.vercel.app/api/live/estado` (HTTP 200)

---

## 3. Procedimiento de rollback

Si tras un release a `prod` aparece un fallo en producción, hay dos niveles de rollback según la urgencia:

### Nivel 1: *Instant Rollback* de Vercel (< 30 segundos)

Vuelve instantáneamente el tráfico de `https://election29n.vercel.app` al despliegue de producción anterior sin esperar a un build:

- **Desde la web de Vercel:**
  1. Abre `https://vercel.com/srmisco-s-projects/election29n/deployments`.
  2. Localiza el último despliegue de **Production** que funcionaba correctamente.
  3. Pulsa `⋯` → **Instant Rollback** y confirma.
- **Desde la CLI de Vercel:**
  ```powershell
  vercel rollback --scope srmisco-s-projects
  ```
  *(O indicando el ID/URL exacto del despliegue previo: `vercel rollback <deployment-url> --scope srmisco-s-projects`).*

> **Importante:** *Instant Rollback* restaura inmediatamente producción, pero **no cambia Git**. Hasta que reviertas o corrijas en Git, el siguiente push a `prod` volvería a desplegar el código con fallo.

### Nivel 2: revert en Git sobre `prod` (sin reescribir historia)

Si el fallo requiere dejar `prod` limpio en Git mientras se investiga el arreglo en `dev`:

1. Identifica el SHA del merge commit en `prod`:
   ```powershell
   git fetch origin prod
   git log origin/prod -n 5 --oneline
   ```
2. Crea una rama temporal de revert desde `origin/prod`, aplica `git revert -m 1` y abre un PR de emergencia a `prod`:
   ```powershell
   git worktree add "../e29n-wt/revert-prod" -b hotfix/revert-prod origin/prod
   git -C "../e29n-wt/revert-prod" revert -m 1 HEAD --no-edit
   git -C "../e29n-wt/revert-prod" push -u origin hotfix/revert-prod
   ```
3. Fusiona el PR de `hotfix/revert-prod` → `prod` (vuelve a desplegar el estado sano automáticamente).
4. Limpia el worktree (`git worktree remove "../e29n-wt/revert-prod"`), corrige el fallo en `dev` con su test de regresión y vuelve a lanzar el release cuando esté verificado.

---

## 4. Congelación de cambios (Code Freeze) para la noche del 29N

| Ventana (29/11/2026, Europe/Madrid) | Regla | Qué sí se puede cambiar |
|---|---|---|
| **Hasta las 18:00** | Releases normales desde `dev` tras pasar checklist y ensayo con simulación | Código, estilos, datos estáticos |
| **18:00 – 19:30** | **Congelación suave:** solo correcciones de bugs críticos detectados en el ensayo general, con prueba obligatoria en `dev` | Bugfixes críticos + apagar simulación (`LIVE_SOURCE=api`) |
| **Desde las 19:30 hasta el final del escrutinio** | **Congelación total en `prod`:** no se fusiona ningún PR a `prod` salvo caída total del servicio | Ajustes en caliente sin redesplegar: `config:pollMs` en Redis (`60000` / `120000` ms) o ingesta desde PC (Plan B) |
