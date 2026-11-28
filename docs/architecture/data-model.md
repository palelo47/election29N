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

## Porra (Redis)

```ts
interface Porra {
  id: string;                // nanoid de 10 caracteres, va en la URL
  nombre: string;
  creadaEn: string;
  cierre: string;            // '2026-11-29T19:00:00Z' = 20:00 Europe/Madrid (igual para todas)
}

interface Apuesta {
  porraId: string;
  nick: string;              // único dentro de la porra, 2-24 caracteres
  tokenHash: string;         // SHA-256 del token secreto que guarda el navegador
  prediccion: {
    escanos: Record<string, number>;    // agrupacion -> escaños (suma 350); "otros" admitido
    participacion?: number;             // %, opcional
  };
  creadaEn: string;
  actualizadaEn: string;
}

interface Clasificacion {
  porraId: string;
  calculadaEn: string;
  porcEscrutado: number;     // se recalcula durante la noche y es definitiva al 100 %
  filas: Array<{ nick: string; puntos: number; posicion: number }>;
}
```

La regla de puntuación se define en el ticket de la porra. El modelo guarda la predicción completa para que cualquier regla se pueda calcular después.

### Claves en Redis

| Clave | Tipo | Contenido |
|---|---|---|
| `porra:{id}` | hash | `Porra` |
| `porra:{id}:apuestas` | hash | nick → `Apuesta` en JSON |
| `porra:{id}:clasificacion` | string | `Clasificacion` en JSON (caché, TTL 30 s) |
| `live:{eleccion}:{ambitoId}` | string | último `ResumenEnDirecto` o detalle bueno, en JSON |
| `live:meta` | hash | `actualizadoEn`, `origen` (`vercel` / `pc` / `simulacion`), `error` |
| `config:pollMs` | string | intervalo de polling del cliente, en ms |
| `rl:{ip}:{accion}` | string | contador de rate limit (TTL) |

Prefijo de entorno: no hace falta, porque dev y prod tienen bases separadas (IN-03).
