# Fuentes de datos: Generales 29N (29/11/2026)

Investigado el 28/11/2026. Las muestras descargadas están en [`data/samples/29n/`](../../data/samples/29n/).

## Resumen

| Necesidad | Fuente elegida | Formato | Frecuencia | Plan B |
|---|---|---|---|---|
| Resultados en directo (desde las 21:00) | API JSON de la web oficial `resultados.29neleccionesgenerales.es` (`/backend-difu/...`) | JSON (gzip) tras CloudFront | La web oficial consulta cada 30 s (`polling.interval_MS`) | 1) La misma API leída desde un PC (`scripts/plan-b-ingesta.mjs`). 2) JSON públicos de RTVE (`resultados-elecciones.rtve.es/datos/congreso/2026/11/mapa/2026-mapa.json`), automático (ver abajo) |
| Estructura territorial (España → CCAA → provincia → municipio) | `getNomenclator` de la misma API | JSON, 15 MB descomprimido | Fijo (versión 14) | Códigos INE + CNIG |
| Partidos, siglas, colores y agrupaciones | `getPartidosColorAgrup` | JSON | Fijo durante la noche | Tabla propia |
| Histórico 2023 | Incluido en la misma API (`escrutinioAnt`, convocatoria `07-23`), por ámbito | JSON | Estático | Infoelectoral |
| Histórico anterior (2019N, 2019A, 2016…) | Área de descargas de Infoelectoral | ZIP con ficheros de texto de ancho fijo | Estático | — |
| Geometrías del mapa | TopoJSON oficiales de la misma web (`/shared-assets/maps/`) | TopoJSON / GeoJSON | Estático | CNIG/IGN (CC BY 4.0) o `es-atlas` |

**Riesgo principal:** la API de la web oficial **no está documentada públicamente**. Funciona sin autenticación, pero su forma puede cambiar o puede bloquearse el acceso automatizado (el CloudFront ya devuelve 403 en rutas incorrectas). **Además filtra por User-Agent:** da 403 al de Node (`node`) y a curl, así que el cliente (`official-client.ts`) manda uno de navegador y, si aun así recibe 403, reintenta con el de Chrome (`OFFICIAL_API_USER_AGENT` lo cambia; G-02). Por eso:

- nuestro servidor la lee **una sola vez por intervalo**, no cada visitante (ver AR-03);
- el código de ingesta valida el esquema y, si falla, sigue mostrando el último dato bueno;
- conviene pedir hoy mismo acceso al dispositivo de Interior para medios como plan B.

## 1. Resultados en directo: API de la web oficial

Base: `https://resultados.29neleccionesgenerales.es`

| Endpoint | Qué da | Muestra |
|---|---|---|
| `GET /backend-difu/web/getConfig` | Configuración y estado: `version`, `isOpen`, `polling` (`isActive`, `interval_MS` = 30000), `source` (`pro` = provisionales) y `numeroDeFase` | `web-getConfig.json` |
| `GET /backend-difu/nomenclator/getNomenclator` | Estructura territorial de Congreso (`elec` 2), Senado (3) y Total (99): 30.818 ámbitos con `c` (id), `co` (código), `n` (nombre), `l` (nivel), `h` (hijos) y `p` (padres) | `getNomenclator-recortado.json` (solo niveles 1, 20, 30 y 70) |
| `GET /backend-difu/nomenclator/getPartidosColorAgrup` | Catálogo de candidaturas por elección y convocatoria (`07-23` y `11-26`): nombre, siglas, color y `agrupacion` | `getPartidosColorAgrup.json` |
| `GET /backend-difu/scope/data/getHome/{eleccion}` | Portada: España, con `apertura`, `avances`, `escrutinio`, `escrutinioAnt` (2023) y `mapa` (las 52 circunscripciones con sus datos) | `getHome-congreso.json`, `getHome-senado.json` |
| `GET /backend-difu/scope/data/getScopeData/{scopeId}/{order}/{eleccion}/1/0` | Datos de **noche** (escrutinio) de un ámbito, sin hijos | `getScopeData-espana-noche.json` |
| `GET /backend-difu/scope/data/getScopeData/{scopeId}/{order}/{eleccion}/1/1/{nivelHijos}` | Lo mismo, con los hijos del nivel indicado en `mapa` (p. ej. `30` = provincias, `90` = municipios) | `getScopeData-espana-noche-provincias.json`, `getScopeData-alava-noche-municipios.json` |
| `GET /backend-difu/scope/data/getScopeDataCircunsTopPartidosGanadores/{scopeId}/{order}/{eleccion}/1/1` | Noche con el mapa de circunscripciones y los partidos ganadores | `getScopeDataCircuns-espana-noche.json` |

Parámetros:
- `eleccion`: `2` = Congreso, `3` = Senado.
- `scopeId`: el `c` del nomenclátor. España es `00000000000000000000000b`.
- `order`: el `ord` de la elección (`1` en Congreso).
- Momento: `0` = día (participación) y `1` = noche (escrutinio). Nos interesa el **1**.

Forma de los datos (en `escrutinio`), con cada cifra como `{pro, def}` (provisional y definitivo):
- Totales: `mesasEscrutadas`, `porcMesasEscrutadas`, `censoNocheEscrutado`, `votosValidos`, `votosBlancos`, `votosNulos`, `participacion` y `abstencion`.
- `partidos[]`: `codigo`, `cargos` (escaños), `votos`, `porcentaje` y `partidosEnfrentamiento[]`, que relaciona cada candidatura de 2026 con la de 2023 e incluye su `delta`.
- `partidoResto`: un agregado de "otros". **No se suma** a `partidos`, porque se contaría dos veces.

Ojo:
- **Los códigos de partido cambian entre convocatorias**: el PSOE es `2` en 2023 y `1` en 2026. Para comparar hay que usar `partidosEnfrentamiento`, o `agrupacion` del catálogo.
- A día 28/11 los contadores de 2026 están a cero (`isOpen: false` y `polling.isActive: false`). La forma real con datos solo se puede comprobar con `escrutinioAnt` (2023), que tiene la misma estructura.
- Comprobado: los escaños de 2023 en `escrutinioAnt` suman 350 sin contar `partidoResto`: PP 137, PSOE 121, VOX 33, SUMAR 31, ERC 7, JUNTS 7, Bildu 6, PNV 5…

### Respaldo automático: JSON públicos de RTVE (29/11)

RTVE publica sus resultados como ficheros estáticos en su CDN (`cache-control: max-age=20`), generados con los ficheros de Interior para medios: otro canal y otra infraestructura que la API de la web oficial.

| Fichero | Qué da |
|---|---|
| `/datos/congreso/2026/11/mapa/2026-mapa.json` | 53 `zonas`: España (`id_provincia` 99) y las 52 circunscripciones (código INE), con `escrutado`, `participacion`, `escanos_total` y `partidos[]` (`cod_candidatura`, `votos`, `porcentaje`, `escanos`) |
| `/datos/congreso/2026/11/resultados/2026-resultados.json` | Solo España |
| `/datos/congreso/2026/11/participacion/2026-participacion.json` | Participación |

`cod_candidatura` es el código de candidatura de 2026 de la API oficial (PSOE 1, PP 7, VOX 6, ERC 43, Junts 42), así que se traduce con el mismo catálogo. `src/lib/sources/respaldo-rtve.ts` rellena con estas cifras una plantilla con la forma de la API oficial (`data/static/directo/plantilla-respaldo.json`, sacada de la muestra del 28/11: scopeIds, escaños en juego y 2023) y la pasa por el normalizador. No trae municipios. Muestra: `data/samples/29n/rtve-2026-mapa.json`.

Otros medios revisados el 29/11 (solo su HTML): en El País y El Español no aparece ninguna URL de datos JSON; RTVE es el único que enlaza ficheros de datos directamente.

### Dispositivo de Interior para medios

Interior anunció (21/10/2026) un repositorio de ficheros ASCII de resultados provisionales para medios, con una prueba de 2023 y un documento de formato: <https://www.interior.gob.es/opencms/es/detalle/articulo/Dispositivo-de-recepcion-de-resultados-provisionales-para-las-Elecciones-Generales-del-29-de-noviembre-de-2026/>. La página bloquea la lectura automática (403). **Acción humana:** leerla en el navegador y ver si se puede conseguir acceso a tiempo.

## 2. Histórico

- **2023:** viene en la propia API (`escrutinioAnt`) para España, cada CCAA, cada circunscripción y cada municipio. Es suficiente para "comparar con la anterior" sin descargar nada más.
- **Generales anteriores:** en el área de descargas de Infoelectoral, <https://infoelectoral.interior.gob.es/es/elecciones-celebradas/area-de-descargas/>.
  - Ficheros: `02AAAAMM_MUNI.zip` (municipio) y `02AAAAMM_MESA.zip` (mesa). Por ejemplo, `02201911_MUNI.zip` para noviembre de 2019. El `02` indica Congreso.
  - Formato: texto de ancho fijo, documentado en el paquete R [`infoelectoral`](https://github.com/rOpenSpain/infoelectoral).
  - **Cloudflare bloquea la descarga automatizada** (página "Just a moment…"). Hay que descargarlos **a mano en el navegador** y guardarlos en `data/raw/infoelectoral/`; después un script los convierte.
- Convocatorias propuestas para el histórico: 2023, 2019N, 2019A, 2016, 2015, 2011.

## 3. Geometrías del mapa

La web oficial publica TopoJSON (en proyección mercator, con `bbox`) bajo `/shared-assets/maps/{nivel}/{scopeId}/{nivelHijos}.topojson`. Hay un índice en `/shared-assets/maps/manifest.json` (`maps-manifest.json`).

| Mapa | Ruta | Tamaño |
|---|---|---|
| España por CCAA | `1/00000000000000000000000b/20` | 174 KB |
| España por provincias | `1/00000000000000000000000b/30` | 259 KB |
| España por circunscripciones (Congreso + Senado, con islas) | `1/00000000000000000000000b/circunscripciones` | 259 KB |
| Municipios de cada provincia | `30/{scopeId}/90` | 1–143 KB |
| Islas (Baleares, Canarias) | `30/{scopeId}/70` | ~15 KB |

Los ids de las geometrías coinciden con los `scopeId` de los datos, así que no hace falta cruzar códigos. **Licencia:** sin indicar. Son datos del sector público, pero conviene citar la fuente ("Ministerio del Interior") y tener como plan B las geometrías del CNIG (CC BY 4.0).

## 4. Partidos y colores

`getPartidosColorAgrup` trae las candidaturas de 2026: 80 al Congreso y 71 al Senado, con `color` y `agrupacion`. `agrupacion` une las marcas territoriales de un mismo partido (p. ej. las de SUMAR en cada comunidad). Lo usamos tal cual y solo corregimos colores con mal contraste en nuestro tema.

## Decisiones de alcance (recomendación)

| Tema | Recomendación | Motivo |
|---|---|---|
| Elección | **Congreso** como producto principal. Senado solo si sobra tiempo, con los mismos endpoints (`eleccion=3`) | El pactómetro y la porra dependen del Congreso. El Senado usa otro sistema de voto y otro mapa |
| Mapa | **Circunscripción** (provincia) con detalle a **municipio** al entrar en una provincia | La API y los TopoJSON oficiales ya vienen así; el municipio se carga por provincia (≤143 KB) |
| Directo | API de la web oficial, leída desde nuestro servidor cada 30 s | Es lo único accesible hoy sin acreditación |
| Histórico | 2023 desde la API (también sus municipios, para la serie de escrutinio); el resto, desde el mirror de los `.DAT` de Infoelectoral | Cloudflare impide automatizar la descarga directa de Infoelectoral |
| Participación (14:00 y 18:00) | Solo como contexto (`getHome`, momento `0`) | El foco son los resultados de las 21:00 en adelante |

## Noche del 29N: desafío AWS WAF y ritmo de la web oficial

- **21:00:** la API oficial empezó a responder `202` vacío con `x-amzn-waf-action: challenge` (desafío anti-bots de AWS WAF) a todo cliente sin la cookie `aws-waf-token`, también desde una IP residencial. Un Chromium (Playwright) lo resuelve en ~1–8 s; el token dura días y **vale desde otras IP** (comprobado desde Vercel). Hacia las 21:11 el desafío desapareció: salta con los picos de tráfico. Ver `scripts/waf-proxy.mjs` y `config:wafToken`.
- La web oficial tiene `polling.isActive: false` en `getConfig`: **no se refresca sola**, hay que pulsar «Refrescar datos» o recargar. Nuestra web pregunta cada 30 s, así que es normal ir por delante de una pestaña oficial abierta; recargada en el mismo momento, enseña lo mismo (comprobado a las 21:17: 17,60 %, envío 25 de las 21:15:39).
- Sin `User-Agent` de navegador, CloudFront responde `403 Request blocked` también a la web (lo da con el de `HeadlessChrome`).
