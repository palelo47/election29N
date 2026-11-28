# Arquitectura: Election Night 29N

Dashboard para la noche electoral de las generales del **29/11/2026**, centrado en los resultados de las **21:00 en adelante**. Tiene cuatro secciones: **pactómetro**, **histórico**, **mapa** con detalle por circunscripción y municipio, y **porra**, que se cierra a las **20:00**.

## Componentes

```mermaid
flowchart LR
    subgraph Fuente oficial
        API["API JSON de resultados.29neleccionesgenerales.es<br/>(/backend-difu, CloudFront)"]
        MAPS["TopoJSON oficiales<br/>(/shared-assets/maps)"]
    end

    subgraph Vercel ["Vercel (Hobby)"]
        direction TB
        ING["Route Handlers de ingesta<br/>/api/live/*<br/>normaliza + valida"]
        CDN[("CDN de Vercel<br/>s-maxage 30 s")]
        PORRA["Route Handlers porra<br/>/api/porra/*<br/>cierre 20:00 en servidor"]
        STATIC["Páginas Next.js<br/>+ datos estáticos<br/>(histórico, mapas, partidos)"]
    end

    DB[("Almacenamiento free tier<br/>(porra + último dato bueno)<br/>Upstash Redis, ADR 0005")]

    subgraph Navegador
        UI["App React<br/>pactómetro · histórico · mapa · porra<br/>polling cada 30 s"]
    end

    API -->|1 lectura por intervalo| ING
    ING --> CDN --> UI
    ING <-->|último dato bueno| DB
    MAPS -->|copiados en build| STATIC
    STATIC --> UI
    UI <--> PORRA <--> DB
```

| Pieza | Qué hace | Dónde |
|---|---|---|
| **App web** | Interfaz de las cuatro secciones, pensada primero para móvil, con tema claro y oscuro | Next.js (App Router), React y TypeScript: [ADR 0001](../adr/0001-framework.md) |
| **Ingesta en directo** | Lee la API oficial, valida el esquema, lo convierte a nuestro modelo y lo sirve cacheado. Si la fuente falla, sirve el último dato bueno | Route Handlers en `/api/live/*`. Estrategia de caché y consumo: [ADR 0004](../adr/0004-datos-en-directo.md) |
| **Caché** | Hace que todos los visitantes compartan una sola lectura de la fuente por intervalo | CDN de Vercel (`Cache-Control: s-maxage`, `stale-while-revalidate`) |
| **Datos estáticos** | Histórico (2023 desde la API; anteriores desde Infoelectoral), mapas TopoJSON y catálogo de partidos | Ficheros en el repo, generados por scripts y servidos como estáticos |
| **Gráficos y mapa** | Hemiciclo, barras de bloques, histórico y mapa coroplético con detalle | Apache ECharts: [ADR 0002](../adr/0002-graficos.md) y [ADR 0003](../adr/0003-mapa.md) |
| **Porra** | Crear, compartir y comparar apuestas; cierre a las 20:00 aplicado en el servidor; ranking al final | Route Handlers en `/api/porra/*` y Upstash Redis: [ADR 0005](../adr/0005-almacenamiento.md) |
| **Lógica electoral** | D'Hondt con umbral del 3 %, mayorías y bloques | Librería pura en TypeScript, compartida por cliente y servidor (DG-03) |

## Flujo de la noche

1. **Hasta las 20:00:** la porra admite apuestas. A las 20:00 el servidor deja de aceptar apuestas nuevas y cambios.
2. **20:00–21:00:** pantalla de espera con la participación como contexto y la cuenta atrás.
3. **Desde las 21:00:** el navegador consulta `/api/live/*` cada 30 s. La CDN responde casi siempre sin llamar a la fuente, y solo un acceso por intervalo llega a la API oficial.
4. **Al final del escrutinio:** ranking final de la porra y foto final de los resultados.

## Estructura de carpetas (propuesta para DG-01)

```
src/
  app/                  rutas: / (pactómetro), /historico, /mapa/[[...ambito]], /porra, /api/*
  components/           UI compartida (sistema de diseño, DG-02)
  features/             pactometro/, historico/, mapa/, porra/
  lib/
    electoral/          dominio puro: tipos, D'Hondt, mayorías (DG-03)
    sources/            cliente de la API oficial y normalización (DG-04)
data/
  samples/29n/          respuestas reales de la API oficial (para tests y simulación)
  static/               histórico, partidos y mapas ya procesados
docs/
  architecture/         este documento y data-sources.md
  adr/                  decisiones
  howto/                guías
```

## Documentos relacionados

- [Fuentes de datos](data-sources.md)
- [Investigación de datos históricos (HI-02)](historico-data-sources.md)
- [Modelo de datos](data-model.md)
- [Sistema de diseño](design-system.md)
- [ADR 0001: Framework](../adr/0001-framework.md)
- [ADR 0002: Gráficos](../adr/0002-graficos.md)
- [ADR 0003: Mapa](../adr/0003-mapa.md)
- [ADR 0004: Datos en directo y consumo del free tier](../adr/0004-datos-en-directo.md)
- [ADR 0005: Almacenamiento y porra sin login](../adr/0005-almacenamiento.md)
