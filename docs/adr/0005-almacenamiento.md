# ADR 0005: Upstash Redis (free) para la porra y el último dato bueno; estáticos en el repo

- **Estado:** aceptada
- **Fecha:** 28/11/2026

## Contexto

Tres tipos de dato:

| Dato | Cambia | Volumen | Quién escribe |
|---|---|---|---|
| Histórico, mapas, catálogo de partidos | No (se generan antes de la noche) | ~3–10 MB | Scripts en build |
| Resultados en directo | Cada 30 s | ~15 KB normalizado por ámbito | Handler de ingesta (o el PC del plan B) |
| Porra | Hasta las 20:00, luego solo se lee | Cientos o miles de apuestas de < 1 KB | Usuarios |

## Decisión

- **Estáticos en el repo** (`data/static/`), servidos como ficheros por la CDN. No hace falta base de datos.
- **Upstash Redis** desde el Marketplace de Vercel, plan gratuito, igual que en `muros-pantalla`. Una base para **Preview (dev)** y otra para **Production**, provisionadas en IN-03. Variables: `KV_REST_API_URL`, `KV_REST_API_TOKEN` (o `UPSTASH_REDIS_REST_*`). Cliente: `@upstash/redis` (HTTP, sin conexiones persistentes).
- Redis guarda:
  - `live:{eleccion}:{ambito}` con el último dato bueno normalizado, más `live:meta` (hora y origen);
  - `config:pollMs` con el intervalo de polling, que se puede cambiar en caliente;
  - las claves de la porra (ver el [modelo de datos](../architecture/data-model.md)).

### Identidad en las porras: admin con código, participantes sin login

*Revisado el 28/11/2026 (PR-01): sustituye al diseño inicial de porra creada por cualquiera con nick y token.*

- **Solo el admin crea porras.** Entra en `/porras/admin` con un código único, guardado en Redis como hash con sal (PR-02). La sesión es una cookie `HttpOnly` firmada.
- Cada porra tiene un **UUID v4** y se comparte como `/porras/<uuid>`. No aparece en la navegación pública.
- **Participar no pide login:** nombre, nota y escaños, una vez y sin edición posterior. Nadie que no sea admin ve participantes, cuántos hay ni otras porras.
- Mitigaciones de abuso:
  - rate limit por IP (con la IP hasheada);
  - un máximo de 500 participaciones por porra;
  - validación estricta en servidor (PR-04).
- Riesgo aceptado: alguien con el enlace puede enviar varias participaciones con nombres distintos (es una porra entre conocidos).
- **El cierre a las 20:00:00 Europe/Madrid lo comprueba el servidor**, nunca el reloj del navegador. El admin puede cerrar antes.
- Contrato y claves: `src/lib/porras/types.ts` y [modelo de datos](../architecture/data-model.md#porras-redis).

## Alternativas descartadas

- **Neon Postgres:** más potente, pero hacen falta migraciones y un ORM, y la porra es clave-valor.
- **Login para participantes (Auth.js o Clerk):** fricción para compartir por WhatsApp y más trabajo. No compensa para una noche. El admin usa un código propio (PR-02).
- **Vercel Blob para el último dato bueno:** las escrituras frecuentes cuentan como operaciones avanzadas en Hobby. Redis es más simple.

## Límites a vigilar (comprobar en el panel de Upstash)

Plan gratuito: del orden de **500 k comandos al mes** y **256 MB**.

- Ingesta: unas 2 escrituras por ciclo de 30 s durante 4 h, unas **1.000**.
- Lecturas de fallback: solo cuando falla la fuente.
- Porra: unos 5 comandos por apuesta y un ranking por consulta. El ranking se cachea en la CDN 30 s, lo que da **pocos miles**.

Cabe con mucho margen.

## Consecuencias

- IN-03 crea las dos bases y conecta las variables de entorno.
- En local (`npm run dev`) sin variables de Redis se usa un almacén en memoria, para poder desarrollar sin credenciales.
