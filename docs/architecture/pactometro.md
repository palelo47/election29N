# Lógica del pactómetro (`/pactometro`)

Documentación de la capa de dominio implementada en `PM-02` sobre `src/lib/electoral/mayorias.ts` y el contrato de `PM-01` (`src/lib/pactometro/types.ts`).

## Piezas (`src/lib/pactometro/`)

- **`types.ts` (PM-01):** tipos de estado (`SeleccionPactometro`, `PartidoPactometro`, `ResultadoPactometro`), tabla de siglas para URL (`SIGLAS_URL`), equivalencia 2023 → 2026 (`EQUIVALENCIA_2023`) y `PACTOS_PREDEFINIDOS`.
- **`logic.ts` (PM-02):** funciones puras sin efectos secundarios:
  - `alternarVoto(seleccion, clave, voto)`: asigna `"si"`, `"no"` o `"abstencion"`; repetir el mismo voto deja el partido sin decidir.
  - `aplicarPactoPredefinido(pacto, partidos)`: marca `pacto.si` en `"si"` y el resto en `"no"` (o `pacto.no` si viene explícito).
  - `evaluarPactometro(partidos, seleccion, totalEscanos = 350)`: usa `evaluarBloque()` de `src/lib/electoral/mayorias.ts` y devuelve `si`, `no`, `abstencion`, `sinDecidir`, `faltanParaMayoria` y `desenlace`:
    - `"primera"` si `si >= 176` (mayoría absoluta en 1.ª votación);
    - `"segunda"` si `si < 176` y `si > no` (mayoría simple en 2.ª votación);
    - `"no-sale"` si `si <= no`.
  - `reconciliarPartidosDirecto(nuevos, seleccion, anteriores)`: recalcula los escaños al llegar un nuevo tick del escrutinio sin perder la selección; si un partido seleccionado cae a `0` escaños, se conserva en la lista con `escanos: 0`.
  - `partidosDesdeResumen(resumen, origen)`: transforma `/api/live/resumen` a `PartidoPactometro[]` ordenados con `ordenarIdeologicamente()`, aplicando `EQUIVALENCIA_2023` cuando el origen es `"resultado-2023"` o la simulación de 2023.
  - `estadoDesdeSearchParams()` / `estadoASearchParams()`: URL compartible (`/pactometro?si=PSOE,FA&no=PP,VOX&abs=JUNTS&origen=2023&pantalla=1`), tolerante a siglas desconocidas y con alias de compatibilidad (`SUMAR` → `FA`).
- **`escenarios.ts` (PM-02):** 4 escenarios fijos de 350 escaños para tests y `dev:mock`:
  - `resultado-2023` (23J oficial: 179 síes en la investidura);
  - `empate-175` (bloqueo 175–175);
  - `ningun-bloque` (Congreso fragmentado sin mayoría de bloque);
  - `partido-bisagra` (un partido de 8 escaños cambia el desenlace entre `no-sale`, `segunda` y `primera`).

## Pactos predefinidos (propuesta para validación humana)

Definidos en `PACTOS_PREDEFINIDOS` (`src/lib/pactometro/types.ts`), redactados de forma neutra sin nombres de líderes:
1. **Bloque de la investidura de 2023** (`PSOE + FA + Podemos + ERC + Junts + EH Bildu + PNV + BNG + CC`)
2. **PP + VOX**
3. **PP + VOX + UPN + CC**
4. **PSOE + PP**
