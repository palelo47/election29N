# Investigación de datos: módulo de históricos (`/historico`)

Investigación realizada el 28/11/2026 para `HI-02`. Sirve de base técnica para el diseño del módulo (`HI-01`) y para el pipeline de ingesta y almacenamiento (`HI-03`).

---

## Resumen ejecutivo

| Necesidad | Fuente recomendada | Acceso automatizado | Licencia / atribución | Plan B |
|---|---|---|---|---|
| **2023 (`07-23`) nacional + 52 provincias** | Ya en el repo: `data/static/historico/07-23.json` (API oficial 29N) | Sí (local) | Sector público — «Fuente: Ministerio del Interior» | ZIP oficial `02202307_MUNI.zip` |
| **2011–2019N nacional, provincial y municipal** (`11-19`, `04-19`, `06-16`, `12-15`, `11-11`) | Ficheros oficiales `.DAT` de Infoelectoral vía mirror público `JaimeObregon/infoelectoral` (`files/congreso/02AAAAMM_MUNI/`) | **Sí (HTTP 200 en GitHub raw, sin Cloudflare)** | Datos oficiales del Ministerio del Interior (Ley 37/2007). **No copiar código AGPL/GPL**: escribir parser propio en Node.js | Descarga manual en navegador desde Infoelectoral a `data/raw/infoelectoral/` |
| **2023 (`07-23`) municipal** (solo si se reconstruye la evolución intranoche de 2023) | Descarga manual única de `02202307_MUNI.zip` (~2,5 MB) desde Infoelectoral | No (Cloudflare HTTP 403 en descargas automáticas) | Sector público — «Fuente: Ministerio del Interior» | Reconstrucción provincial con `07-23.json` (menor precisión) o `origen: "no_disponible"` |
| **Evolución de escaños según % escrutado** | **No existe archivo oficial público de snapshots intranoche de 2011–2023.** Recomendación: reconstrucción empírica con **votos municipales reales (`05`/`06`) + D'Hondt**, claramente etiquetada en UI + grabación real en directo el 29N | Sí (calculado en build/ingesta con `repartoDHondt`) | Cálculo propio sobre datos del Ministerio del Interior | Mostrar estado «Serie intranoche no disponible» en convocatorias sin captura real |
| **Rebrandings, alianzas y equivalencias con 2026 (`11-26`)** | Catálogo declarativo versionado `data/static/historico/linajes.json` cruzado con `getPartidosColorAgrup.json` (`11-26`) | Sí (repo) | Propio + catálogo oficial de Interior | — |

---

## 1. Resultados definitivos de elecciones anteriores

### 1.1 Estado actual en el repositorio

Ya contamos con `data/static/historico/07-23.json` (**30,9 KB**, 350 escaños exactos, 52 circunscripciones) generado por `scripts/build-historico.mjs` a partir de `escrutinioAnt` de la API oficial 29N (`data/samples/29n/getScopeData-espana-noche-provincias.json`).

**Carencia menor detectada en el esquema actual de `07-23.json`:** no guarda explícitamente `censo` ni `mesas` (aunque el censo de escrutinio se puede derivar como `votosValidos + votosNulos + abstencion`). Conviene añadir `censo` (y `mesas` si está disponible) al esquema normalizado de `HI-03` para alimentar el bloque de estadísticas sin cálculos implícitos.

### 1.2 Fuentes evaluadas para convocatorias anteriores (`2019N`, `2019A`, `2016`, `2015`, `2011`…)

1. **Área de descargas de Infoelectoral (Ministerio del Interior) — fuente oficial primaria**
   - URL: `https://infoelectoral.interior.gob.es/es/elecciones-celebradas/area-de-descargas/`
   - Ruta de ficheros usada por `rOpenSpain/infoelectoral`: `https://infoelectoral.interior.gob.es/estaticos/docxl/apliextr/02AAAAMM_MUNI.zip` (`02` = Congreso).
   - **Verificación empírica (28/11/2026):** tanto la web como la URL directa del ZIP devuelven **HTTP 403** con reto anti-bot de Cloudflare (`<title>Just a moment...</title>`). No es automatizable desde CLI ni CI; requiere descarga manual en navegador.

2. **Mirror público de los `.DAT` oficiales en GitHub (`JaimeObregon/infoelectoral`) — vía automatizable verificada**
   - URL: `https://github.com/JaimeObregon/infoelectoral/tree/master/files/congreso`
   - **Verificación empírica (28/11/2026):** acceso directo con **HTTP 200** vía `raw.githubusercontent.com`, sin Cloudflare ni autenticación.
   - **Cobertura verificada para Congreso:** incluye los paquetes descomprimidos `_TOTA`, `_MUNI` y `_MESA` para **2019N (`02201911`)**, **2019A (`02201904`)**, **2016 (`02201606`)**, **2015 (`02201512`)**, **2011 (`02201111`)**, además de 2008, 2004, 2000, 1996, 1986, 1982, 1979 y 1977 (faltan 1989, 1993 y 2023; para 2023 ya tenemos la API 29N).
   - **Prueba de concepto ejecutada sobre `02201911_MUNI` (10N 2019):** parseando `03021911.DAT` (24,7 KB), `07021911.DAT` (12,5 KB) y `08021911.DAT` (32,5 KB) se reprodujeron al voto exacto las **52 provincias**, los **350 escaños** (`PSOE 120`, `PP 89`, `VOX 52`, `PODEMOS-IU 26 + ECP 7 + PODEMOS-EU 2 = 35`, `ERC 13`, `Cs 10`…), `censoEscrutinio = 37.001.379`, `mesas = 59.555`, `blancos = 217.227`, `nulos = 249.487` y `votosCandidaturas = 24.041.001`.
   - **Cuidado con licencias:** el código de `JaimeObregon/infoelectoral` es **AGPL-3.0** y el paquete R `rOpenSpain/infoelectoral` es **GPL-2**. Los **ficheros `.DAT` electorales** son datos oficiales del Ministerio del Interior reutilizables según la Ley 37/2007 (atribución obligatoria: *«Fuente: Ministerio del Interior»*). En `HI-03` **no se copiará código** de ninguno de esos repositorios: se implementará un parser propio en Node.js (~100 líneas) basado en el diseño de registro oficial de Interior.

3. **Otras fuentes evaluadas y descartadas como primaria**
   - **`generales29n.com` (Color Vivo Internet):** dispone de históricos desde 1977 en `https://api.generales29n.com/v1/hist/{eleccion}/{ambito}.json`, pero `datos.generales29n.com` bloquea el acceso directo (404/solo widgets) y `api.generales29n.com` requiere solicitar una clave `X-Api-Key` personal. Al ser un intermediario privado, no conviene depender de él teniendo los `.DAT` oficiales de Interior. Útil solo como referencia cruzada manual si se desea.
   - **`datos.gob.es`:** redirige a Infoelectoral o contiene datasets parciales por comunidad/ayuntamiento sin homogeneidad estatal.

### 1.3 Diseño de registro oficial de los ficheros `.DAT` (Infoelectoral)

Todos los `.DAT` usan codificación **`ISO-8859-1` (`latin1`)** y columnas de ancho fijo (posiciones 1-indexadas, inclusivas, verificadas contra el PoC de 10N):

| Fichero | Tamaño aprox. | Contenido | Campos clave (posiciones 1-indexadas) |
|---|---:|---|---|
| `0302AAMM.DAT` | 19–157 KB | Catálogo de candidaturas | `9-14` `codigo_partido`, `15-64` `siglas`, `65-214` `denominacion`, `215-220` `cod_prov`, `221-226` `cod_aut`, `227-232` `cod_nacional` |
| `0702AAMM.DAT` | ~12,5 KB | Totales por España, CCAA y provincia | `10-11` `cod_ccaa`, `12-13` `cod_prov` (`99` = total superior), `14` `distrito` (`9` = total ámbito), `15-64` `nombre`, `73-77` `mesas`, `86-93` `censo_escrutinio`, `110-117` `avance_14h`, `118-125` `avance_18h`, `126-133` `votos_blancos`, `134-141` `votos_nulos`, `142-149` `votos_candidaturas`, `150-155` `escanos` |
| `0802AAMM.DAT` | 28–33 KB | Votos y escaños por candidatura y provincia | `10-11` `cod_ccaa`, `12-13` `cod_prov`, `14` `distrito`, `15-20` `codigo_partido`, `21-28` `votos`, `29-33` `escanos` |
| `0502AAMM.DAT` | ~1,9 MB | Totales por municipio (~8.131 municipios) | `10-11` `cod_ccaa`, `12-13` `cod_prov`, `14-16` `cod_municipio`, `17-18` `cod_distrito` (`99` = total municipio; filtrar `99` para evitar duplicar distritos urbanos), `137-141` `mesas`, `150-157` `censo_escrutinio`, `190-197` `blancos`, `198-205` `nulos`, `206-213` `votos_candidaturas` |
| `0602AAMM.DAT` | ~3,0–3,4 MB | Votos por candidatura y municipio | `10-11` `cod_prov`, `12-14` `cod_municipio`, `15-16` `cod_distrito` (filtrar `99`), `17-22` `codigo_partido`, `23-30` `votos` |

**Dos matices importantes comprobados en el PoC de 10N (`03021911.DAT`):**
- En `05`/`06` los municipios grandes tienen filas por distrito (`cod_distrito != "99"`) además del total municipal (`cod_distrito == "99"`). Filtrar siempre `cod_distrito === "99"` para no contar doble.
- `cod_nacional` en `03*.DAT` **no siempre agrupa coaliciones confederales**: en 10N 2019, `PODEMOS-IU` (26 esc.), `ECP-GUANYEM` (7 esc.) y `PODEMOS-EU` (2 esc.) tienen distinto `cod_nacional`, y algunas siglas vienen truncadas a 11–12 caracteres (`¡TERUEL EXI`, `MÉS COMPROM`). Por eso es imprescindible pasar los datos por el mapa de normalización de la sección 3.

---

## 2. Evolución de escaños según el voto escrutado (punto crítico)

### 2.1 Disponibilidad real de snapshots intranoche históricos

Tras auditar las fuentes oficiales, archivos web y repositorios públicos, la conclusión es inequívoca: **no existe ningún archivo abierto y completo con la serie intranoche (porcentaje a porcentaje) de los escrutinios de 2011–2023.**

- **Ministerio del Interior (Infoelectoral):** solo archiva y publica los resultados consolidados al 100 % (definitivos). Las webs de difusión provisional de cada noche (`resultados.generales23j.es`, `resultados.10noviembre2019.es`, `resultados.eleccionesgenerales19.es`) se retiran tras los comicios.
- **Wayback Machine (Internet Archive CDX API, verificado el 28/11/2026):**
  - 23J (`2023-07-23 18:00–03:00 UTC`): solo existe **1 única captura JSON** del endpoint nacional de Congreso (`20230723200439`), insuficiente para trazar una evolución.
  - 28A (`2019-04-28`): **0 capturas JSON**.
  - 10N (`2019-11-10`): sin serie de snapshots disponible (timeout / sin capturas completas de API).
- **Medios y GitHub (`RTVE`, `EL PAÍS`, `elDiario.es`, búsqueda en GitHub):** sus gráficas intranoche consumen feeds internos cerrados durante la emisión y no publican un dataset histórico abierto con los ticks de escrutinio de convocatorias pasadas.

### 2.2 Opciones evaluadas y recomendación

| Opción | En qué consiste | Pros | Contras / riesgos |
|---|---|---|---|
| **A. Híbrida: reconstrucción empírica municipal + D'Hondt (etiquetada) + grabación real del 29N** *(Recomendada)* | Para `2011–2023`, usar los **votos reales de los ~8.131 municipios** (`05`+`06`) ordenados según el orden real del recuento en España: municipios pequeños (menos mesas) primero → capitales urbanas al final, con retraso horario de 1 h en Canarias (`35`, `38`). En 20–25 cortes (`5 %, 10 %, …, 100 %`), acumular votos reales por provincia y aplicar `repartoDHondt()` (`src/lib/electoral/dhondt.ts`). En `11-26` (29N), guardar snapshots reales durante el directo. | 100 % basada en votos reales municipales; reproduce el fenómeno real del recuento español (sesgo rural → urbano y baile de restos D'Hondt); converge exactamente a los **350 escaños oficiales** al 100 %; permite tener la gráfica operativa en todas las convocatorias. | **No es el registro minuto a minuto oficial** de aquella noche (un municipio pequeño concreto pudo retrasarse). Requiere etiqueta clara en UI (`Insignia` / pie explicativo) para no inducir a error. Para 2023 requiere descargar 1 vez `02202307_MUNI.zip` a mano (~2,5 MB). |
| **B. Reconstrucción solo provincial** (como `simulator.ts`) | Escalar votos provinciales con sesgos sintéticos por provincia. | No requiere descargar `02202307_MUNI.zip` para 2023. | No captura el contraste rural vs. capital dentro de cada provincia (Madrid, Barcelona, Valencia, Sevilla…), por lo que la curva es artificial. Solo válida como plan B temporal para 2023 si no se descarga el ZIP municipal. |
| **C. Solo convocatorias con serie intranoche real** | Mostrar un estado vacío explicativo en 2011–2023 y activar la gráfica únicamente para convocatorias grabadas en directo (empezando por 29N 2026). | Cero aproximación metodológica. | Deja la cuarta funcionalidad clave vacía para todas las elecciones históricas hasta después del 29N. |

### 2.3 Esquema propuesto para `evolucionEscrutinio`

El contrato de datos debe soportar las tres situaciones de forma explícita y transparente para `HI-01` y `HI-06`:

```ts
export type OrigenEvolucion = "real" | "reconstruida_municipal" | "no_disponible";

export interface PuntoEvolucion {
  /** Porcentaje de voto/censo escrutado en este corte (0..100). */
  porcEscrutado: number;
  /** Hora peninsular opcional (solo disponible en series reales, p. ej. "21:35"). */
  hora?: string;
  /** Escaños acumulados por partidoId en este punto (solo partidos con >=1 escaño en algún punto). */
  escanos: Record<string, number>;
}

export interface EvolucionEscrutinio {
  origen: OrigenEvolucion;
  notaMetodologica: string;
  puntos: PuntoEvolucion[];
}
```

**2023 sin descarga manual (HI-08):** si no está `02202307_MUNI.zip` en `data/raw/infoelectoral/`, `npm run data:historico` reconstruye 2023 con los votos de 2023 de cada municipio que publica la API oficial del 29N como resultado anterior (`escrutinioAnt` en el detalle de cada provincia). Guarda las 52 respuestas en `data/raw/api-29n/07-23-municipios/`, de modo que `--offline` las reutiliza. Si el zip está, se usa el zip.

---

## 3. Rebrandings, alianzas y equivalencias con partidos actuales (`11-26`)

### 3.1 Por qué hace falta una capa de linajes

Inspeccionando el catálogo oficial de 29N (`data/samples/29n/getPartidosColorAgrup.json`, 48 agrupaciones en `11-26` frente a 59 en `07-23`) y los `.DAT` de Infoelectoral:

1. **Los códigos cambian en cada elección:** `PSOE` es `000094` en `11-19`, `2` en `07-23` y `1` en `11-26`; `PP` es `000083` en `11-19`, `5` en `07-23` y `7` en `11-26`.
2. **El espacio político se reorganiza entre convocatorias** (especialmente evidente al comparar 2015–2023 con las candidaturas reales del 29N 2026):
   - En `11-26`, la izquierda estatal a la izquierda del PSOE concurre separada en **`FA` (Frente Amplio, agrup. `13`)**, **`PODEMOS` (agrup. `12`)**, **`COMPROMÍS: FRONT VALENCIÀ` (`77`)** y **`UPC` (`30`)**, mientras que en `07-23` fueron juntas bajo **`SUMAR` (`10`)**.
   - En Navarra, **`UPN-PP` (`67`)** va en coalición en `11-26`, igual que en `2011/2015/2016`, mientras que en `07-23` fueron por separado (`U.P.N.` y `PP`) y en `2019A/2019N` fueron con Ciudadanos en **`NA+` (Navarra Suma)**.
   - En Cataluña, el espacio posconvergente pasó por **`CiU` (2011) → `DL` (2015) → `CDC` (2016) → `JxCAT-JUNTS` (2019A/2019N/2023) → `JxCat` (`42` en 2026)** (con la escisión `PDeCAT-E-CiU` en 2023).

### 3.2 Modelo de datos de dos niveles (para `HI-01` y `HI-03`)

Para pintar un **hemiciclo fiel a la elección seleccionada** y al mismo tiempo **compararlo con los partidos de 2026** sin distorsionar la historia, separamos dos conceptos:

1. **Identidad histórica de la candidatura (`partidoId`):** slug estable de esa marca/coalición (p. ej. `sumar`, `up`, `mas-pais`, `cs`, `na-plus`, `ciu`, `amaiur`, `pp`, `psoe`). Conserva **sus siglas, su nombre y su color original** de aquella elección.
2. **Linaje hacia 2026 (`data/static/historico/linajes.json`):** cada `partidoId` declara su relación con las agrupaciones oficiales del 29N (`11-26`), con tipo explícito para que el diseño (`HI-01`) pueda mostrar etiquetas/badges o vista comparada:

```ts
export type TipoRelacionLinaje =
  | "continuidad"        // Mismo partido (PSOE, PP, VOX, ERC, PNV, BNG)
  | "rebranding"         // Cambio de marca/sigla (AMAIUR -> EH BILDU; CiU/DL/CDC -> JxCat)
  | "alianza"            // Concurrió en coalición (NA+ -> UPN-PP + Cs; CCa-PNC-NC -> CCa-1ºCAN + UPC)
  | "escision_o_reagrup" // Reorganización múltiple (SUMAR 2023 <-> FA + PODEMOS + COMPROMÍS 2026)
  | "sin_equivalente";   // Partido extinto o sin candidatura en 2026 (Cs, UPyD, PRC, CUP)

export interface LinajePartido {
  partidoId: string;
  siglas: string;
  nombre: string;
  color: string;
  /** Orden orientativo izquierda -> derecha para el hemiciclo (ajustable por HI-01). */
  ordenHemiciclo: number;
  /** Relación con las agrupaciones de 2026 (clave = `agrupacion` de 11-26). */
  relacion2026: {
    tipo: TipoRelacionLinaje;
    agrupaciones2026: string[]; // p. ej. ["13", "12", "77"] para SUMAR 2023
    etiquetaCorta: string;      // p. ej. "Hoy: FA + Podemos + Compromís"
    detalle?: string;
  };
}
```

### 3.3 Mapa de equivalencias principales (2011 → 2026)

| Partido / coalición histórica | Convocatorias con escaños | Color ref. | Tipo relación con 2026 | Equivalente en 29N 2026 (`agrupacion` `11-26`) |
|---|---|---|---|---|
| **PP** (incl. PP-PAR, PP-FORO) | 2011–2023 | `#0556a1` | `continuidad` | `7` (`PP`) |
| **PSOE** (incl. PSC, PSE-EE, PSdeG…) | 2011–2023 | `#e11318` | `continuidad` | `1` (`PSOE`) |
| **VOX** | 2019A–2023 | `#1ec118` | `continuidad` | `6` (`VOX`) |
| **SUMAR** (incl. ECP, Compromís, Més…) | 2023 | `#ff0b57` | `escision_o_reagrup` | `13` (`FA`) + `12` (`PODEMOS`) + `77` (`COMPROMÍS`) |
| **Unidas Podemos** (`PODEMOS-IU`, `ECP`, `En Común`) | 2016–2019N | `#6b2e83` | `escision_o_reagrup` | `12` (`PODEMOS`) + `13` (`FA`) |
| **Podemos** + confluencias (`ECP`, `En Marea`, `Compromís-Pod.`) | 2015 | `#6b2e83` | `escision_o_reagrup` | `12` (`PODEMOS`) + `13` (`FA`) + `77` (`COMPROMÍS`) |
| **IU / IU-UP / La Plural** | 2011, 2015 | `#d91c24` | `alianza` | `13` (`FA`, integrado en Frente Amplio) |
| **Más País** (`MÁS PAÍS-EQ`, `Més Compromís`) | 2019N | `#0fddc4` | `alianza` | `13` (`FA`) + `77` (`COMPROMÍS`) |
| **Compromís** (`COMPROMÍS-Q`) | 2011 | `#f15722` | `rebranding` | `77` (`COMPROMIS-EUPV-PODEM-ERPV`) |
| **ERC** (`ERC-CATSÍ`, `ERC-SOBIRANISTES`) | 2011–2023 | `#ff4d5a` | `continuidad` | `43` (`ERC`) |
| **JxCat / Junts** (`JxCAT-JUNTS`) | 2019A–2023 | `#00c5b3` | `continuidad` | `42` (`JxCat`) |
| **CiU** (2011) / **DL** (2015) / **CDC** (2016) | 2011–2016 | `#18307b` | `rebranding` | `42` (`JxCat`, sucesor principal del espacio) |
| **EH Bildu** | 2015–2023 | `#8cb500` | `continuidad` | `133` (`EH BILDU`) |
| **Amaiur** | 2011 | `#008c99` | `rebranding` | `133` (`EH BILDU`) |
| **EAJ-PNV** | 2011–2023 | `#288a59` | `continuidad` | `70` (`EAJ-PNV`) |
| **BNG** | 2011, 2019N–2023 | `#76b2e1` | `continuidad` | `109` (`BNG`) |
| **UPN** (2023) / **UPN-PP** (2011–2016) | 2011–2016, 2023 | `#0c007c` | `alianza` | `67` (`UPN-PP`, en coalición en 2026) |
| **NA+** (Navarra Suma = UPN + PP + Cs) | 2019A–2019N | `#2a52be` | `alianza` | `67` (`UPN-PP`) |
| **CCa / CCa-PNC / CCa-PNC-NC** | 2011–2023 | `#e8c900` | `rebranding` | `28` (`CCa-1ºCAN`; en 2019N junto a `NC-BC` → `30`) |
| **Teruel Existe** (`¡TERUEL EXISTE!`) | 2019N | `#01653f` | `continuidad` | `21` (`TERUEL EXISTE`) |
| **Geroa Bai** | 2011 | `#fa8278` | `continuidad` | `66` (`GBAI`) |
| **Ciudadanos (Cs)** | 2015–2019N | `#eb6109` | `sin_equivalente` | Sin candidatura en 2023 ni 2026 |
| **CUP-PR** | 2019N | `#e0c900` | `sin_equivalente` | Sin candidatura en 2026 |
| **UPyD** | 2011 | `#e5007d` | `sin_equivalente` | Partido extinto |
| **PRC** | 2019A–2019N | `#c2ce0c` | `sin_equivalente` | Sin candidatura en 2026 |
| **FAC (Foro Asturias)** | 2011 | `#17375e` | `sin_equivalente` | Sin candidatura propia en 2026 |

> Todos los colores pasan en UI por `colorPartido()` (`src/lib/partidos/colores.ts`) para garantizar contraste ≥ 3:1 en tema claro y oscuro, siempre acompañados de sigla (daltonismo).

---

## 4. Estrategia de almacenamiento, tamaño y rendimiento (Vercel Hobby)

Alineado con [ADR 0005](../adr/0005-almacenamiento.md), **todo el módulo de históricos vive como JSON estático en el repositorio** (`0` comandos de Upstash Redis, `0` coste de base de datos):

```text
data/static/historico/
├── index.json         # ~1,5 KB  — catálogo ligero de convocatorias (para el selector)
├── linajes.json       # ~8 KB    — rebrandings, alianzas y equivalencias con 2026
├── 07-23.json         # ~37 KB   — Generales 23J 2023 (+ evolución)
├── 11-19.json         # ~38 KB   — Generales 10N 2019 (+ evolución)
├── 04-19.json         # ~38 KB   — Generales 28A 2019 (+ evolución)
├── 06-16.json         # ~37 KB   — Generales 26J 2016 (+ evolución)
├── 12-15.json         # ~38 KB   — Generales 20D 2015 (+ evolución)
└── 11-11.json         # ~37 KB   — Generales 20N 2011 (+ evolución)
```

### Estimación de peso y consumo

- **Tamaño medido real:** `07-23.json` actual pesa **30,9 KB** sin comprimir (~5,5 KB gzip). Añadir `censo`, `mesas` y una serie de evolución de 20–25 cortes (~12 partidos con escaños) suma **~5–7 KB** por elección → **~38 KB sin comprimir (~7 KB gzip)** por convocatoria.
- **Total para 6 convocatorias (2011–2023):** **~235 KB en el repo (~45 KB gzip)**.
- **Los ficheros `.DAT` / `.zip` crudos (`data/raw/infoelectoral/`, ~5 MB por elección) NO se versionan en Git** (añadir `data/raw/` a `.gitignore` si procede). Solo se descargan temporalmente al ejecutar el script generador en `HI-03`.
- **Carga bajo demanda en runtime:**
  - La página `/historico` (Server Component) puede cargar `index.json`, `linajes.json` y la convocatoria inicial (por defecto `07-23` o la de `?eleccion=`) en servidor, y servir el cambio de convocatoria desde un Route Handler estático cacheado (`GET /api/historico/[convocatoria]` con `Cache-Control: public, max-age=3600, s-maxage=86400`) — o mediante ficheros en `public/data/historico/` servidos directamente por la CDN de Vercel sin invocar funciones Serverless.
  - **Recomendación para Vercel Hobby:** servir los JSON de detalle como activos estáticos en CDN (o Route Handler con `s-maxage=86400` y `revalidate = false`) evita consumir invocaciones/CPU de funciones la noche electoral.

---

## 5. Alcance propuesto y requisitos que desbloquea

### Convocatorias recomendadas para la primera entrega (`HI-03`)
Las **6 últimas elecciones generales al Congreso** (cubre todo el ciclo multipartidista reciente + el último bipartidismo como referencia):
`2023 (23J)` · `2019N (10N)` · `2019A (28A)` · `2016 (26J)` · `2015 (20D)` · `2011 (20N)`.
El mismo parser podrá añadir 2008, 2004, 2000… más adelante en minutos sin cambiar código.

### Requisitos de salida para `HI-01` (Diseño) y `HI-03` (Ingesta)

1. **Para `HI-01` (Diseño):**
   - Contemplar en la gráfica de evolución por escrutinio la señalización de `origen` (`"reconstruida_municipal"` vs `"real"` vs `"no_disponible"`) con los tokens de estado del sistema de diseño.
   - Usar el modelo de `linajes.json` (`continuidad`, `rebranding`, `alianza`, `escision_o_reagrup`, `sin_equivalente`) para diseñar cómo se muestran los rebrandings/alianzas en el hemiciclo y en la tabla comparativa frente a los partidos de 2026 (`11-26`).
2. **Para `HI-03` (Ingesta y almacenamiento):**
   - Escribir parser propio en Node.js (`scripts/import-infoelectoral.mjs`, sin código GPL/AGPL) capaz de leer `.DAT` tanto desde `data/raw/infoelectoral/` como desde el mirror público de `.DAT` oficiales de Interior.
   - Validar automáticamente en cada convocatoria: **52 circunscripciones**, **350 escaños exactos** (nacionales y suma provincial) y **reproducción D'Hondt** sobre los votos definitivos.
   - Generar `linajes.json`, las 6 convocatorias (`11-11` a `07-23`) y la capa tipada en `src/lib/historico/`.
3. **Decisión abierta para el usuario antes de arrancar `HI-03`:**
   - ¿Confirmas la **Opción A** para la evolución de escaños por voto escrutado (reconstrucción empírica a partir de votos municipales reales + D'Hondt, claramente etiquetada como estimación), o prefieres la **Opción C** (no mostrar la gráfica en elecciones sin captura intranoche real)?
   - Si eliges la Opción A, ¿descargas `02202307_MUNI.zip` desde Infoelectoral para que **2023** también use orden municipal real (para 2011–2019N ya se puede automatizar al 100 %)?
