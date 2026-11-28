# ADR 0001: Next.js (App Router) + TypeScript en Vercel

- **Estado:** aceptada
- **Fecha:** 28/11/2026

## Contexto

Necesitamos una app web pública para la noche del 29/11. Debe tener secciones con estado en el cliente (polling cada 30 s, mapa interactivo), unos pocos endpoints de servidor (ingesta con caché y la porra) y despliegue automático en Vercel Hobby con dos entornos (`dev` y `prod`). Hay poco tiempo y varios agentes trabajando en paralelo.

## Decisión

- **Next.js, última versión estable, con App Router**, en **TypeScript estricto**.
- Páginas renderizadas en el servidor o estáticas cuando el dato no cambia (histórico y mapas). Componentes de cliente solo donde hay interacción o polling.
- **Route Handlers** (`app/api/*/route.ts`) para la ingesta y la porra, en el runtime Node.js por defecto.
- **npm** como gestor de paquetes y **Node 22** (lo mismo que los otros proyectos de la cuenta).
- Polling en el cliente con **TanStack Query** (`refetchInterval`).
- Estilos con **Tailwind CSS**, con los tokens de color (incluidos los de partidos) definidos como variables CSS (DG-02).

## Alternativas descartadas

- **Vite + SPA y funciones sueltas de Vercel**, como en `muros-pantalla`: es posible, pero habría que montar a mano el enrutado, el renderizado en servidor y las cabeceras de caché que Next.js ya integra con la CDN de Vercel.
- **Astro o SvelteKit:** encajarían, pero el equipo y los agentes rinden más con React y Next.js, y Vercel los soporta de primera.

## Consecuencias

- Vercel detecta Next.js sin configuración; `vercel.json` solo hace falta para `git.deploymentEnabled`.
- Funciones dentro de los límites de Hobby: cuantas menos invocaciones, mejor, y la caché de la CDN es obligatoria (AR-03).
