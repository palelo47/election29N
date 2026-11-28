# ADR 0004: Datos en directo con un proxy cacheado en la CDN de Vercel

- **Estado:** aceptada
- **Fecha:** 28/11/2026

## Contexto

- La fuente es la API JSON de la web oficial (ver [data-sources.md](../architecture/data-sources.md)). **No envía cabeceras CORS**, así que el navegador no puede llamarla directamente: hace falta un servidor intermedio.
- La web oficial consulta su API cada **30 s**, y no tiene sentido ir más rápido.
- Pico de tráfico: **de 21:00 a ~00:30**, mientras dura el escrutinio.
- Estamos en **Vercel Hobby**. Si se supera un límite, Vercel **pausa el proyecto** hasta el siguiente ciclo. Es el riesgo más grave de la noche.

## Decisión

### Flujo

```
navegador ──(cada N s)──► /api/live/* ──► CDN de Vercel (s-maxage=30)
                                              │ fallo de caché: ~1 vez cada 30 s por región
                                              ▼
                                        Route Handler ──► API oficial
                                              │ ok: normaliza, valida, guarda "último dato bueno"
                                              │ error: devuelve el "último dato bueno" (Redis)
```

### Endpoints propios

| Endpoint | Contenido | Origen | Caché |
|---|---|---|---|
| `GET /api/live/estado` | `{ abierto, fase, version, pollMs, actualizadoEn }`: si hay escrutinio y **cada cuánto debe preguntar el cliente** | `web/getConfig` + variable de entorno `LIVE_POLL_MS` | `s-maxage=30` |
| `GET /api/live/resumen?e=congreso` | España: % escrutado, participación, votos y escaños por partido (agrupado), y las 52 circunscripciones con su ganador y escaños. Alimenta el pactómetro y el mapa nacional | `getScopeDataCircunsTopPartidosGanadores` (16 KB gzip) o `getScopeData/.../1/1/30` (56 KB gzip) | `s-maxage=30, stale-while-revalidate=300` |
| `GET /api/live/ambito/{scopeId}` | Una circunscripción con sus municipios (vista de detalle del mapa) | `getScopeData/{scopeId}/1/2/1/1/90` (~40 KB) | `s-maxage=60, stale-while-revalidate=300` |

- Las respuestas propias van **normalizadas y recortadas**: solo lo que pinta la UI, con un objetivo de ≤ 15 KB gzip para `resumen`.
- Cabeceras: `Cache-Control: public, s-maxage=…, stale-while-revalidate=…` (Vercel cachea en su CDN las respuestas GET de los Route Handlers que las llevan).

### Cliente

- TanStack Query con `refetchInterval = pollMs` (lo indica el servidor y por defecto son 30 s) y **sin polling con la pestaña oculta** (`refetchIntervalInBackground: false`).
- **Antes de las 21:00** (`abierto=false` o 0 % escrutado): pantalla de espera que solo pregunta `estado` cada 60 s.
- Si `resumen` falla, se mantiene en pantalla el último dato con el aviso "sin actualizar desde HH:MM".

### Último dato bueno

En cada lectura correcta, el handler guarda la respuesta normalizada en Redis (ADR 0005). Si la fuente falla, da 403 o devuelve un esquema inesperado, sirve ese dato con `stale: true`. Así la web nunca se queda en blanco.

## Estimación de consumo frente a Hobby

Límites de Hobby que tomamos como referencia (**comprobar en Dashboard → Usage antes de la noche**): ~1 M de *Edge Requests* al mes, ~100 GB de transferencia, ~1 M de invocaciones de funciones y unas 4 h de CPU activa.

Supuestos: una sesión dura 3,5 h (21:00–00:30) con la pestaña visible el 60 % del tiempo y polling de 30 s:

| Concepto | Por sesión | 1.000 sesiones | 3.000 sesiones |
|---|---|---|---|
| Peticiones de polling (`resumen`) | 3,5 × 120 × 0,6 ≈ **250** | 250 k | 750 k |
| Carga inicial (HTML, JS, mapas) | ~30 | 30 k | 90 k |
| **Edge Requests** | **~280** | **~280 k (28 %)** | **~840 k (84 %)** ⚠️ |
| Transferencia (resumen ≤ 15 KB + ~1 MB inicial) | ~4,7 MB | ~4,7 GB | ~14 GB |
| Invocaciones de función | — | ~2/min por región × 210 min ≈ unos pocos miles | igual (la CDN absorbe el resto) |

**Conclusión:** el límite que manda son las **Edge Requests**. Con polling de 30 s caben unas **3.000 sesiones**. Con 60 s, unas 6.000.

## Planes B

| Situación | Acción |
|---|---|
| Uso de Edge Requests > 60 % del mes | Subir `LIVE_POLL_MS` a 60.000 o 120.000 desde Vercel. Los clientes lo recogen de `/api/live/estado` en el siguiente ciclo. Hay que redesplegar para que la variable de entorno surta efecto, así que conviene leerla de Redis (una clave `config:pollMs`) y cambiarla al momento |
| La API oficial bloquea las IPs de Vercel (403) | **Ingesta desde un PC:** el script `npm run ingest:push` lee la API oficial desde un portátil cada 30 s y escribe el dato normalizado en Redis. Los handlers sirven lo que haya en Redis. Hay que probar el acceso desde Vercel **hoy** en el despliegue de dev |
| La API oficial cambia de forma | La validación (zod) falla, se sigue sirviendo el último dato bueno y salta una alerta en `/api/live/estado` (`stale: true`) |
| La API oficial cae | Igual: último dato bueno con su hora, visible en la UI |

## Consecuencias

- Necesitamos Redis desde el principio (ADR 0005, IN-03).
- DG-04 implementa el cliente de la fuente, la normalización y el modo simulación (que reproduce `escrutinioAnt` de 2023 interpolando el escrutinio de 0 a 100 %, porque la API solo da el resultado final de 2023).
- IN-04 vigila Edge Requests en la noche. El runbook (HT-05) recoge los umbrales y las acciones.
