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

### Identidad en la porra: sin login

- Cualquiera **crea una porra** (un grupo) y obtiene un enlace para compartir: `/porra/{porraId}`.
- Para **apostar** basta un **nick** único dentro de la porra. Al apostar, el servidor devuelve un **token secreto** que el navegador guarda en `localStorage`; con él se puede editar la apuesta hasta las 20:00.
- Riesgos aceptados: alguien con el enlace puede crear nicks falsos (es una porra entre amigos) y, si se pierde el token, no se puede editar.
- Mitigaciones: límite de apuestas por porra (p. ej. 200), nick de 2 a 24 caracteres y rate limit por IP en la creación.
- **El cierre a las 20:00:00 Europe/Madrid lo comprueba el servidor**, nunca el reloj del navegador.

## Alternativas descartadas

- **Neon Postgres:** más potente, pero hacen falta migraciones y un ORM, y la porra es clave-valor.
- **Login (Auth.js o Clerk):** fricción para compartir por WhatsApp y más trabajo. No compensa para una noche.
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
