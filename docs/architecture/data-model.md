# Modelo de datos

Tipos comunes del dominio. Viven en `src/lib/electoral/types.ts` (DG-03) y los usan el cliente, los handlers y los scripts. La correspondencia con la API oficial se explica en [data-sources.md](data-sources.md).

## Dominio electoral

```ts
type Eleccion = 'congreso' | 'senado';            // API oficial: 2 | 3
type Convocatoria = string;                         // '11-26' (29N), '07-23', '11-19'… (MM-AA, como la API)
type Nivel = 'nacional' | 'comunidad' | 'circunscripcion' | 'isla' | 'municipio';
                                                    // API: l = 1 | 20 | 30 | 70 | 90

interface Partido {
  codigo: string;            // código de la candidatura EN ESA convocatoria (cambia entre convocatorias)
  agrupacion: string;        // agrupa marcas territoriales; clave estable para comparar y para la porra
  siglas: string;
  nombre: string;
  color: string;             // #RRGGBB del catálogo oficial, ajustable en el sistema de diseño
}

interface Ambito {
  id: string;                // scopeId de la API ("c" del nomenclátor), p. ej. '00000000000000000000000b' = España
  codigo: string;            // código INE / electoral ("co")
  nombre: string;
  nivel: Nivel;
  padreId: string | null;
  escanos?: number;          // escaños en juego (circunscripciones)
}

interface ResultadoPartido {
  agrupacion: string;
  codigo: string;
  votos: number;
  porcentaje: number;        // sobre votos válidos
  escanos: number;
}

interface Resultado {
  eleccion: Eleccion;
  convocatoria: Convocatoria;
  ambitoId: string;
  tipo: 'provisional' | 'definitivo';   // API: pro | def
  porcEscrutado: number;     // porcMesasEscrutadas
  participacion: number;     // %
  votosValidos: number;
  votosBlancos: number;
  votosNulos: number;
  abstencion: number;
  partidos: ResultadoPartido[];         // ordenados por votos; SIN el agregado "partidoResto"
  actualizadoEn: string;     // ISO 8601
}

// Respuesta de /api/live/resumen
interface ResumenEnDirecto {
  nacional: Resultado;
  anterior: Resultado;                  // misma estructura, convocatoria 07-23 (escrutinioAnt)
  circunscripciones: Array<{
    ambitoId: string;
    nombre: string;
    porcEscrutado: number;
    ganador: string | null;             // agrupacion
    escanos: Record<string, number>;    // agrupacion -> escaños
  }>;
  partidos: Record<string, Pick<Partido, 'siglas' | 'nombre' | 'color'>>; // por agrupacion
  stale: boolean;                       // true si es el último dato bueno por fallo de la fuente
}
```

Reglas:
- **Mayoría absoluta:** 176 de 350.
- **Reparto:** D'Hondt por circunscripción con umbral del 3 % sobre votos válidos (incluido el voto en blanco). Lo usa la librería para proyectar y para validar contra los escaños oficiales.
- **Comparar entre convocatorias** siempre por `agrupacion` o con `partidosEnfrentamiento`, nunca por `codigo`.

## Porras (Redis)

El contrato completo está en **`src/lib/porras/types.ts`**: tipos, límites, claves y utilidades. Ese fichero manda; aquí va el resumen.

**Flujo:**
1. El admin crea porras en `/porras/admin`.
2. Cada porra tiene un UUID v4 y se comparte como `/porras/<uuid>`.
3. Quien tenga el enlace envía **una participación**: nombre, nota y escaños, y después ya no se puede editar.
4. Nadie que no sea admin ve participantes, cuántos hay ni otras porras.
5. El servidor deja de aceptar participaciones a las **20:00 de Madrid** (`CIERRE_POR_DEFECTO`), o antes si el admin cierra la porra.

### Tipos de porra

| Tipo | Escaños | Opciones (en este orden) |
|---|---|---|
| `espana` | 350 (Congreso) | PP · PSOE · VOX · FA (Frente Amplio) · Regionalistas (todo lo demás) |
| `catalunya` | 48 (Barcelona 32, Girona 6, Lleida 4, Tarragona 6) | PSC · ERC · Junts · PP · VOX · Comuns-FA · Otros |

- Cada opción lista las **agrupaciones** del catálogo oficial de 2026 que suma al comparar con el resultado real, o `"resto"`. Así el resultado por opción sale de los datos en directo con `resultadoPorOpcion()`.
- **Catalunya:** son las fuerzas que concurren el 29N con más del 1,5 % en las encuestas de noviembre (YouGov/ARA, 13/11: PSC 29,6 · ERC 19,0 · PP 13,1 · VOX 12,2 · Junts 10,3 · Comuns-FA 6,0). Aliança Catalana, la CUP y Podemos no presentan candidatura al Congreso en Cataluña. Por eso hay seis fuerzas y «Otros», y no ocho.
- Los escaños de una participación son enteros ≥ 0 y **suman exactamente** el total del tipo.

### Entidades

```ts
interface Porra {            // solo la ve el admin
  id: string;                // UUID v4, va en /porras/<id>
  nombre: string;            // ≤ 80
  tipo: "espana" | "catalunya";
  cierre: string;            // ISO; por defecto 2026-11-29T19:00:00Z (20:00 Madrid)
  cerradaManualmente: boolean;
  preguntas: PreguntaExtra[];   // preparado para preguntas sí/no o de texto corto; hoy vacío
  creadaEn: string; actualizadaEn: string;
}

interface Participacion {    // no se edita
  id: string;                // UUID v4
  porraId: string;
  nombre: string;            // 2–40; se puede repetir
  nota: string;              // 0–280
  escanos: Record<string, number>;          // opcion.id -> escaños, suman el total del tipo
  respuestas: Record<string, boolean | string>;
  creadaEn: string;
}
```

Vistas por API:
- `PorraPublica` (GET `/api/porras/[id]`): nombre, tipo, ámbito, total, opciones, preguntas, cierre y `aceptaParticipaciones`. **Nada más.**
- `NuevaParticipacion` (POST): `{ nombre, nota, escanos, respuestas? }`. Errores tipados en `ErrorParticipacion`: `no_encontrada` (404), `cerrada`, `llena`, `invalida` con detalle por campo, y `demasiadas_peticiones`.
- `PorraResumenAdmin` (listado del admin): incluye el número de participantes.
- `DatosPorraAdmin` (alta y edición).

**Puntuación:** ver «Scoring de las porras» más abajo (PR-07). Es una función pura sobre las participaciones y `resultadoPorOpcion()`; la clasificación se calcula al vuelo y solo se guarda al finalizar la porra.

### Scoring de las porras (PR-07)

Gana quien tenga **menos error total**. El error total pesa al 50 % dos errores, y cada uno se normaliza dividiéndolo entre el **mayor error de ese tipo entre los participantes de la misma porra**, así que siempre está entre 0 y 1.

**1. Error de bloques (50 %).** Se reparten los escaños en dos bloques: la **derecha** y el resto.

| Tipo | Bloque derecha | Resto |
|---|---|---|
| `espana` | PP + VOX | PSOE, FA, Regionalistas |
| `catalunya` | PP + VOX + Junts | PSC, ERC, Comuns-FA, Otros |

`errorBloque = |derechaPredicha − derechaReal| / derechaReal`. Como los dos bloques suman siempre el total, basta con el error de la derecha. Se muestra como porcentaje.

**2. Error por partidos (50 %).** Error absoluto por opción y su **media cuadrática** (RMSE) sobre todas las opciones del tipo, «Regionalistas»/«Otros» incluidos, para castigar los errores grandes: `errorPartidos = √( Σ (predichoₖ − realₖ)² / nº opciones )`, en escaños.

**3. Normalización y total.**
- `nBloque = errorBloque / max(errorBloque de la porra)`; ídem `nPartidos` con `errorPartidos`.
- `errorTotal = 0,5 · nBloque + 0,5 · nPartidos` (0 = perfecto, 1 = el peor en las dos cosas).
- Clasificación por `errorTotal` ascendente.

**Casos límite:**
- Si el mayor error de un tipo es 0 (todos aciertan ese apartado), su parte normalizada vale 0 para todos.
- Si `derechaReal = 0` (solo al empezar el escrutinio), el error de bloque usa la diferencia absoluta en escaños y no se muestra el %. No cambia la clasificación, porque `derechaReal` es igual para todos y desaparece al normalizar.
- Con un solo participante, sus partes normalizadas valen 1 (o 0 si acierta).
- **Empates** de `errorTotal`: gana el menor `errorPartidos`; luego el menor error de bloque; luego quien participó antes (`creadaEn`). Si aun así empatan, comparten puesto.
- Sin escrutinio (0 % escrutado o ámbito sin datos) no hay clasificación: se muestra «Aún sin datos».

**Código:** `calcularClasificacion()` en `src/lib/porras/scoring.ts` (PR-09); el bloque de la derecha está en `BLOQUE_DERECHA` y cada fila trae `puntos = 100 · (1 − errorTotal)` para pantalla.

**Resultado real.** Sale de `/api/live/resumen` con `resultadoPorOpcion()`: en `espana`, los escaños nacionales; en `catalunya`, la suma de Barcelona, Girona, Lleida y Tarragona. Lo calcula `getResultadoRealPorra()` (`src/lib/porras/resultado-real.ts`, PR-10) sobre el mismo `getResumenEnDirecto()` que la portada; en Catalunya el % escrutado es la media de sus cuatro provincias ponderada por escaños. La simulación (`dev:mock`) usa las agrupaciones de 2023, así que se traducen a las de 2026 (PP, PSOE, VOX, SUMAR → FA, ERC, Junts) con `EQUIVALENCIA_SIMULACION_2023_A_2026`. Durante la noche son los escaños del escrutinio en curso, así que la clasificación «en directo» cambia; al **finalizar**, el admin congela el resultado y la clasificación de ese momento.

**Seguir porra (PR-11):** `GET /api/porras/admin/porras/[id]/clasificacion` (solo admin) devuelve `ClasificacionPorraAdmin`: la porra, el número de participantes, `fuente` (`directo` o `final`), el resultado real con % escrutado y hora, y la clasificación (`null` mientras no hay datos). El servidor guarda el directo 10 s por tipo (`MEMO_RESULTADO_MS`) y el navegador 5 s (`private, max-age=5`), para que el polling del admin no llegue a la API oficial en cada petición.

**Antes del 29N y resultados simulados (PR-17):**
- Hasta las 20:00 de Madrid del 29N (`INICIO_ESCRUTINIO_MS`) la API oficial no publica escrutinio. Si en ese tiempo la fuente falla o da 0 %, la clasificación responde **200** con `clasificacion: null` y `motivoSinDatos: "sin_escrutinio_oficial"`, y la pantalla lo explica («Los resultados oficiales aún no están disponibles…»). Finalizar responde `409 sin_datos`. Después de esa hora, un fallo de la fuente sin dato guardado sigue siendo un `503`.
- `PORRAS_RESULTADO_SIMULADO=true` hace que las porras usen la simulación (escrutinio de 2023 al `PORRAS_RESULTADO_SIMULADO_PCT` %, por defecto 100, igual en todas las instancias) aunque el resto de la app lea la API oficial. Está en `.env.example` para local y debe estar en el entorno `dev` (Preview) de Vercel. **Se ignora con `VERCEL_ENV=production`.** Con datos simulados, la pantalla muestra la insignia «Resultados simulados» y la foto final queda con `resultado.modo: "simulacion"`.

**Finalizar porra (PR-12):** `POST /api/porras/admin/porras/[id]/finalizar` (solo admin) lee el directo en ese momento, cierra la porra (`cerradaManualmente`) y guarda `FinalPorra` (resultado, % escrutado, hora y clasificación completa). Responde `201`; `409 ya_finalizada` con la foto existente si se repite (no cambia), y `409 sin_datos` si aún no hay escrutinio. Una porra finalizada no se puede reabrir (`PATCH` con `cerradaManualmente: false` da `409`), el listado la marca con `finalizada: true` y borrarla borra también la foto.

**Ejemplo (España, real PP 130 · PSOE 110 · VOX 50 · FA 25 · Reg. 35; derecha real 180):**

| | PP | PSOE | VOX | FA | Reg. | Derecha | errorBloque | errorPartidos | nBloque | nPartidos | errorTotal | Puesto |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 140 | 100 | 45 | 30 | 35 | 185 | 2,78 % | 7,07 | 0,50 | 0,58 | 0,539 | 2.º |
| B | 120 | 120 | 60 | 20 | 30 | 180 | 0,00 % | 8,37 | 0,00 | 0,68 | 0,342 | 1.º |
| C | 150 | 95 | 40 | 30 | 35 | 190 | 5,56 % | 12,25 | 1,00 | 1,00 | 1,000 | 3.º |

B gana aunque falla más por partidos que A, porque clava el bloque de la derecha.

### Claves en Redis

| Clave | Tipo | Contenido |
|---|---|---|
| `porras:index` | zset | ids de porra; puntuación = `creadaEn` en ms |
| `porras:porra:{id}` | string | `Porra` en JSON |
| `porras:porra:{id}:participaciones` | hash | participacionId → `Participacion` en JSON (HLEN = participantes) |
| `porras:porra:{id}:final` | string | `FinalPorra` en JSON: foto al finalizar (PR-12); existe solo si está finalizada |
| `porras:admin:code` | string | hash con sal del código de admin (PR-02) |
| `live:{eleccion}:{ambitoId}` | string | último `ResumenEnDirecto` o detalle bueno, en JSON |
| `live:meta` | hash | `actualizadoEn`, `origen` (`vercel` / `pc` / `simulacion`), `error` |
| `config:pollMs` | string | intervalo de polling del cliente, en ms |
| `rl:{hashIp}:{accion}` | string | contador de rate limit con TTL (hash de la IP, nunca la IP) |

Prefijo de entorno: no hace falta, porque dev y prod tienen bases separadas (IN-03).

## Históricos (estáticos)

El contrato de vista de `/historico` está en **`src/lib/historico/types.ts`** (HI-01):
- `ConvocatoriaIndice`: el selector.
- `ResultadoConvocatoria`: totales, partidos, circunscripciones, serie `evolucion` con su `origen` y la convocatoria `anterior`.
- `LinajePartido`: rebrandings y alianzas hacia las agrupaciones de 2026, con `ordenHemiciclo`.
- Vistas derivadas: `agruparComoHoy()` y `variacionEscanos()`.

Los ficheros viven en `data/static/historico/` (`index.json`, `linajes.json`, `<MM-AA>.json`) y los genera el pipeline de HI-03. Fuentes y formato: [historico-data-sources.md](historico-data-sources.md).

## Portada (dashboard general)

Contrato de vista en **`src/lib/dashboard/types.ts`** (DS-01). Lo rellenan `/api/live/resumen` (DS-02 con datos reales, DS-03 en simulación) y `/api/live/ambito/[scopeId]` para el detalle:
- `CabeceraDashboard`: % escrutado, circunscripciones con datos sobre 52, participación con la de 2023 y escaños por agrupación.
- `ProvinciaDashboard`: escaños en juego, % escrutado, participación y `lider`.
  - El líder es el partido con más escaños; si empatan en escaños, el más votado; sin votos, `null`.
  - Su % de voto da la opacidad del mapa (`ESCALA_OPACIDAD`, 4 escalones).
- `DetalleProvinciaDashboard`: resultado por partido con su comparación con 2023.

Orden ideológico de las agrupaciones del 29N, compartido con el pactómetro: `src/lib/partidos/orden.ts`.

### Qué entrega `/api/live/resumen` para la portada (DS-02)

- Cada elemento de `circunscripciones` cumple `ProvinciaDashboard`, más `ganador` (el más votado) y `porcentajes` (agrupación → % de voto). Incluye:
  - `escanosEnJuego`: el reparto de **2026**, de `escrutinio.cargos` de la API (Madrid 38 y Valencia 16, distintos de 2023);
  - `participacion` (0 mientras no hay votos);
  - `lider`, calculado con `liderProvincia()`: más escaños, y si empatan, más votos.
- `cabecera` (`CabeceraDashboard`): % escrutado, circunscripciones con datos sobre 52, participación con la de 2023 para la variación, y escaños nacionales por agrupación.
- Los dos orígenes, la API oficial (`normalizeResumen`) y la simulación (`simulateResumen`), construyen estos campos con las mismas funciones (`src/lib/sources/dashboard.ts`).
- Peso medido a mitad de noche: el resumen pasa de 4,5 KB a 7,1 KB con gzip (de 21,8 a 34,5 KB sin comprimir). Sigue dentro del objetivo de la ADR 0004 (≤ 15 KB gzip).
