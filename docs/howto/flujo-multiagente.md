# Flujo de trabajo multiagente (worktrees + merge a `dev`)

En este proyecto varios agentes (Claude, Gemini…) trabajan en paralelo sobre el mismo repositorio local y comparten un único tablero Kanvas. Este documento fija las reglas para trabajar sin pisarse y ver cada avance en `dev` en tiempo real.

## 1. Principios

1. **Un worktree y una rama por tarea (`task/<ID>`):**
   - La carpeta principal (`E:\Election Night 28N`) se queda **siempre en la rama `dev`**. Ningún agente cambia de rama en esa carpeta.
   - Cada tarea se desarrolla en su propio worktree hermano (`E:\e29n-wt\<ID>`) sobre la rama `task/<ID>`.
2. **Merge inmediato a `dev` al terminar cada tarea:**
   - En cuanto una tarea pasa sus comprobaciones (build, lint, tests), se integra en `dev` y se sube a `origin/dev`.
   - Así el resto de agentes parten de código actualizado y la preview de Vercel en `dev` se actualiza en tiempo real.
   - Al ejecutar el merge desde este PC con las credenciales del propietario, la integración Git de Vercel Hobby despliega automáticamente.
3. **`kanvas.json` está fuera de Git (`.gitignore`):**
   - Solo existe un fichero vivo: `E:\Election Night 28N\kanvas.json`.
   - Nunca entra en commits ni merges, por lo que no hay conflictos ni retrocesos de estado del tablero entre agentes.
   - Desde cualquier worktree, la CLI de Kanvas apunta a ese fichero con `-b "E:/Election Night 28N/kanvas.json"`.

## 2. Ciclo completo de una tarea

### Paso 1: crear el worktree de la tarea

```powershell
powershell -ExecutionPolicy Bypass -File "E:/Election Night 28N/scripts/wt.ps1" start DG-03
```

Esto crea `E:\e29n-wt\DG-03` en la rama `task/DG-03` a partir de `dev` (y copia `.env.local` si existe).

### Paso 2: trabajar y actualizar Kanvas

Todos los cambios, builds y commits se hacen dentro de `E:\e29n-wt\DG-03`. Si la tarea necesita `node_modules`, instala con `npm ci` dentro del worktree.

Para hablar con Kanvas desde dentro del worktree:

```powershell
python "E:/Election Night 28N/.agents/skills/kanvas/kanvas.py" -b "E:/Election Night 28N/kanvas.json" --as gemini note DG-03 "Progreso..."
```

### Paso 3: merge a `dev`, push y limpieza

Con todo commiteado en `task/DG-03` y las pruebas en verde (`npm run lint`, `npm run typecheck`, `npm test`, `npm run format:check` y, si cambia la interfaz, `npm run test:e2e`). Antes, para cualquier `next dev` o `dev:mock` que hayas arrancado en el worktree: bloquea ficheros y el script no podría borrar la carpeta. Además, Next 16 no deja arrancar un segundo `next dev` en la misma carpeta, así que `test:e2e` (que arranca `dev:mock`) necesita el tuyo parado.

```powershell
powershell -ExecutionPolicy Bypass -File "E:/Election Night 28N/scripts/wt.ps1" merge DG-03
```

El script:
1. Comprueba que el worktree está limpio.
2. Adquiere un lock atómico (`.git/wt-merge.lock`) para que dos agentes que acaben a la vez no corrompan el repositorio.
3. Sincroniza `dev` con `origin/dev`, hace `git merge --no-ff task/DG-03` y sube `origin/dev`.
4. Si hubiera conflicto, aborta el merge limpiamente para que el agente haga `git rebase dev` en su worktree, resuelva, vuelva a probar y repita `merge`.
5. Borra el worktree y la rama local `task/DG-03`, y libera el lock.

## 3. Comandos auxiliares

```powershell
# Ver todos los worktrees activos
powershell -ExecutionPolicy Bypass -File "E:/Election Night 28N/scripts/wt.ps1" list

# Eliminar un worktree abandonado sin hacer merge
powershell -ExecutionPolicy Bypass -File "E:/Election Night 28N/scripts/wt.ps1" clean DG-03 -Force
```

## 4. Rama `prod`

Ningún agente hace merge ni push directo a `prod`. El paso de `dev` a `prod` sigue el procedimiento de release (`IN-06`).
