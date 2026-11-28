# Cómo modificar el diseño en Claude (antes Claude Design)

El diseño de la app está exportado como **sistema de diseño en Claude**:
**https://claude.ai/artifact/UEDzHaZWpPiECSjeV4MNw2** (privado: compártelo desde su menú Share para que otros lo abran).

La app independiente claude.ai/design cierra el 14/12/2026. Su sustituto en Claude son los artefactos de tipo **Design System** (tokens, componentes, guías) y **Design** (lienzos para maquetar pantallas).

## Qué contiene

| En el sistema | Sale de |
|---|---|
| Colores en claro y oscuro: `plane`, `surface`, `ink`, estados… | `src/app/globals.css` |
| Colores de partido (`partido-pp`, …), ya ajustados a 3:1 por tema | `src/lib/partidos/colores.ts` + catálogo oficial (`data/samples/29n/getPartidosColorAgrup.json`) |
| Tipografía, espaciado, radios | Clases de Tailwind que usan los componentes |
| Componentes en vivo: `SiteNav`, `Tarjeta`, `Cifra`, `Leyenda`, `UltimaActualizacion`, `Cargando`, `EstadoError`, `EstadoVacio`, `ThemeToggle` | El código real de `src/components`, empaquetado en `window.E29N` |
| Guía de marca (README), guías por componente, portada | `scripts/design-system/content/` |
| Capturas de las cinco pantallas (escritorio claro y móvil oscuro) | La app en modo simulación |

## Modificar el diseño

1. Abre el enlace. Puedes cambiar tokens (colores, tamaños) desde la página, o pedirle cambios a Claude en el chat («haz las tarjetas más compactas», «prueba un acento azul»). Para maquetar una pantalla nueva, pide un **Design** que use este sistema.
2. **Los cambios no vuelven solos al código.** Cuando el diseño te guste, abre una tarea en el tablero (p. ej. «Aplicar cambios del sistema de diseño») y pega el enlace. El agente:
   - lee `project/tokens.json` del artefacto y pasa los cambios a `src/app/globals.css` (y a `colores.ts` si cambian los partidos);
   - adapta los componentes de `src/components/ui` según las guías y capturas nuevas;
   - vuelve a exportar (paso siguiente) para que el sistema y el código coincidan.

## Volver a exportar desde el código

Cuando cambie el diseño en el código, desde un worktree con dependencias instaladas:

```bash
# 1. Capturas (opcional): arranca la app en simulación y captura
#    PowerShell: $env:LIVE_SOURCE="simulacion"; $env:SIMULATION_SPEED="60"; npm run build; npx next start --port 3220
node scripts/design-system/capturas.mjs .design-system-export/capturas --url http://localhost:3220

# 2. Ficheros del sistema (tokens, bundle, CSS, guías) en .design-system-export/project/
node scripts/design-system/build.mjs
```

Después pide a Claude Code que publique `.design-system-export/project/` en el artefacto. Tiene que:
- subir primero las capturas como recursos;
- registrar las capturas en el índice;
- enviar solo los ficheros que hayan cambiado al mismo enlace.

El script escribe además `design-system.index.json`, la base del índice (`project/design-system.json`). Al actualizar, se relee el índice publicado y se conservan sus claves.

- Textos de la guía y vistas previas: edítalos en `scripts/design-system/content/`.
- Componentes exportados: `scripts/design-system/entry.ts` y la lista `COMPONENTES` de `build.mjs`.
- `next/link`, `next/navigation` y `react` se sustituyen por los shims de `scripts/design-system/shims/` para que el bundle funcione fuera de Next.
