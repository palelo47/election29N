# Sistema de diseño

Muestra viva en **`/muestra`**, con los dos temas lado a lado. La página no está enlazada en la navegación.

## Tokens (`src/app/globals.css`)

Son variables CSS con el mismo nombre en Tailwind: `bg-surface`, `text-ink-muted`, `border-line`…

| Token | Uso | Claro | Oscuro |
|---|---|---|---|
| `plane` | Fondo de página | `#f9f9f9` | `#0b0b0b` |
| `surface` | Tarjetas y gráficos | `#ffffff` | `#191919` |
| `surface-2` | Rellenos sutiles, skeletons, hover | `#f1f1f1` | `#242424` |
| `ink` | Texto principal | `#191919` | `#efefef` |
| `ink-muted` | Texto secundario, ejes, leyendas | `#666666` | `#9c9c9c` |
| `line` | Bordes, rejilla | `#e7e7e7` | `#303030` |
| `good` / `warning` / `critical` | Estado (relleno de iconos) | | |
| `good-ink` / `warning-ink` / `critical-ink` | Estado (texto) | | |
| `scrim` | Fondo tras un modal u hoja inferior (`bg-scrim`) | `rgba(0,0,0,.45)` | `rgba(0,0,0,.65)` |

Reglas:
- **Neutral a propósito:** el acento es la tinta (`ink`), no un color. Cualquier color de marca se confundiría con un partido.
- **Los colores de estado se reservan** para avisos, errores y datos desactualizados. Nunca pintan partidos ni series, y siempre van con icono y texto.
- **Tema:** el atributo `data-theme` (`light` o `dark`) de `<html>` lo pone un script en `<head>` antes de pintar: primero la preferencia guardada en `localStorage.tema` y, si no hay, la del sistema. El botón de la cabecera cambia de tema. Un contenedor con `data-theme` fuerza un tema solo en esa zona. La variante `dark:` de Tailwind sigue `data-theme`.

## Colores de partido (`src/lib/partidos/colores.ts`)

Es el único sitio donde se decide el color de un partido.

- **Base:** el color oficial del catálogo de Interior, por `agrupacion`.
- **`AJUSTES_COLOR`:** sustituciones manuales por agrupación. Está vacío a propósito.
- **`colorPartido(agrupacion, colorOficial, tema)`:** garantiza un contraste de **3:1** con la superficie del tema, oscureciendo o aclarando lo mínimo. Lo necesitan, por ejemplo, VOX, EH Bildu y BNG en claro, y PP en oscuro.
- **`colorTextoSobre(fondo)`:** devuelve texto blanco o negro para etiquetas sobre un relleno de color.
- **Los colores oficiales no pasan los criterios de daltonismo** (por ejemplo, EH Bildu y ERC se confunden con deuteranopia). Por eso **la sigla acompaña siempre al color**, en leyenda o etiqueta directa, y cada gráfico tiene una vista en tabla.
- **Siglas (`src/lib/partidos/siglas.ts`):** el normalizador cambia las siglas del catálogo oficial que no sirven como etiqueta corta («COMPROMIS-EUPV-PODEM-ERPV» → «Compromís», «JxCAT - JUNTS» → «Junts», «B.N.G.» → «BNG», «EH BILDU» → «EH Bildu»). Es el único sitio donde se cambian.

Los gráficos de ECharts pintan en canvas y no ven las variables CSS. Obtienen el tema con `useTema()` (`src/components/theme/tema.ts`) y los colores con `colorPartido()`.

## Componentes (`src/components/ui`)

| Componente | Para qué |
|---|---|
| `Tarjeta` | Contenedor de sección con título y un extra opcional a la derecha |
| `Cifra` | Cifra destacada: etiqueta (con punto de color de partido opcional), valor grande en `tabular-nums` y delta con ▲▼ en tinta neutra |
| `Leyenda` | Muestra de color + sigla (+ valor) |
| `Cargando` | Skeleton con `role="status"` |
| `EstadoError` | Error con icono, texto y "Reintentar" opcional |
| `EstadoVacio` | Sin datos todavía (antes de las 21:00) |
| `UltimaActualizacion` | "Actualizado 21:34:05 · 45,3 % escrutado", o el aviso "Sin actualizar desde…" |
| `Insignia` | Etiqueta corta sobre `surface-2`: neutra (modos: «Simulación · 2023», «España · 350») o de estado con icono (bien, aviso, error) |
| `Boton` | Primario (relleno `ink`, uno por pantalla), secundario, peligro y fantasma. 44 px de alto (36 en listas), con estado `cargando` contra el doble envío |
| `CampoTexto` | Etiqueta, campo a 16 px (sin zoom en móvil), «(opcional)», contador «12/280», ayuda y error con icono |
| `FilaEscanos` | Color + sigla, −/+ de 44 px y campo con teclado numérico, limitado a 0…máx |
| `ContadorReparto` | «312 de 350 escaños · Faltan 38», «Reparto completo» (con icono, en `good-ink`) o «Te pasas por 4» (con icono, en `critical-ink`) |
| `Dialogo` | Modal sobre `bg-scrim`: hoja inferior en móvil (85 % del alto como máximo, con asa) y ventana `max-w-lg` desde 640 px. `<dialog>` nativo: foco dentro, Esc y clic fuera cierran, título como h2 |

Formato (`src/lib/format.ts`): `formatNumero`, `formatPorcentaje`, `formatDelta` y `formatHora` (hora peninsular). Dan el mismo resultado en servidor y cliente, así que no causan errores de hidratación.

## Layout

- Cabecera fija. En móvil: la marca y el botón de tema arriba, y las cuatro secciones públicas (Resultados, Pactómetro, Históricos, Mapa) en una fila de pestañas iguales. Desde `sm`, todo en una fila. Las porras no están en la navegación.
- El contenido tiene un ancho máximo de `6xl` con 16 px de margen lateral y nunca desplaza en horizontal (comprobado a 390 px).

## Porras y administración (PR-01)

Maquetas vivas, hechas con los componentes reales, en el sistema de diseño en Claude (https://claude.ai/artifact/UEDzHaZWpPiECSjeV4MNw2):
- grupo **Pantallas · Porras**: formulario España y Catalunya a 390 px, y estados;
- grupo **Pantallas · Admin**: acceso, panel en escritorio y en móvil, y edición con participaciones.

Se ven en los dos temas con el selector de tema de la página. El contrato de datos está en `src/lib/porras/types.ts`.

### `/porras/[id]`: formulario público (PR-05)

- **Una sola columna a 390 px**, de arriba abajo:
  1. «Porra · España» en `secundario`;
  2. el nombre de la porra como h1;
  3. una línea con qué se reparte y la hora de cierre («Reparte los 350 escaños del Congreso de los Diputados. Se cierra a las 20:00 del 29 de noviembre.»);
  4. `Tarjeta` «Tus datos», con `CampoTexto` nombre (obligatorio, máximo 40) y nota (textarea, opcional, máximo 280, con la ayuda «Solo la verá quien organiza la porra.»);
  5. `Tarjeta` «Escaños», con una `FilaEscanos` por opción en el orden del tipo, separadas por `line`.
- **Barra inferior fija** (`plane` al 95 %, borde superior `line`): `ContadorReparto` y `Boton` primario de ancho completo «Enviar participación». Solo se activa con el reparto completo y un nombre válido. Mientras envía, «Enviando…» y desactivado.
- **Al enviar con éxito**, va a `/`. Opcional: un aviso «Participación enviada» (`Insignia` bien) en la portada.
- **Estados** (maqueta *Porra · estados*):
  - porra cerrada: `EstadoVacio` «Esta porra está cerrada»;
  - UUID inválido o inexistente: `EstadoVacio` «Esta porra no existe» (mismo aspecto, sin dar pistas);
  - error de red: `EstadoError` con «Reintentar», sin perder lo escrito;
  - error 429: `EstadoError` «Demasiados intentos seguidos»;
  - errores de validación: el mensaje de cada campo en su `CampoTexto`.
- **Privacidad**: nunca muestra número de participantes, otras participaciones ni enlaces al admin.

### `/porras/admin`: administración (PR-03)

- **Sin sesión**: solo «Administración de porras» y una `Tarjeta` con `CampoTexto` «Código de acceso» (`password`) y `Boton` primario «Entrar».
  - Con error: «Código incorrecto. Te quedan N intentos antes de una pausa de M minutos.» (N y M los fija el backend, PR-02)
  - Con rate limit: el tiempo de espera.
- **Panel**: h1 «Porras», con «Nueva porra» (primario) y «Salir» (fantasma) a la derecha.
  - Una ficha por porra (borde `line`, `radius-xl`), con nombre e insignias de tipo («España · 350») y estado («Abierta» bien / «Cerrada» neutra), y «N participantes».
  - Acciones `sm`: «Copiar enlace» (cambia a «Enlace copiado»), «Participaciones», «Editar» y «Eliminar» (peligro).
  - **Eliminar** pide confirmación en la propia ficha («¿Eliminar la porra y sus N participaciones?» con Eliminar y Cancelar), nunca con `confirm()`.
  - En móvil, las acciones pasan a una fila que se reparte en varias líneas debajo del nombre.
- **Crear o editar**: `Tarjeta` «Datos».
  - Campos: nombre (máximo 80); cierre (`datetime-local`, por defecto 20:00 del 29/11, en hora de Madrid); tipo como dos opciones grandes (radio) que muestran escaños y siglas.
  - «No se puede cambiar el tipo cuando ya hay participaciones.»
  - Botones: Guardar (primario) y Cancelar (fantasma).
- **Participaciones**: `Tarjeta` con el número de participantes en `extra`. Por cada una: nombre, hora (`formatHora`), nota entre comillas en `ink-muted` y una `Leyenda` con sigla y escaños de cada opción.

### Scoring en el admin: seguir y finalizar porra (PR-08)

Maquetas vivas en el grupo **Pantallas · Admin**: *Seguir porra* (escritorio, con el conmutador «Aún sin datos»), *Seguir porra · móvil*, *Finalizar porra* y *Resultados finales* (escritorio y móvil). Están hechas con las vistas reales de `src/features/porras/clasificacion-vistas.tsx` (la pantalla conectada al API es `seguir-porra.tsx`, PR-13, que refresca con el `pollMs` de `/api/live/estado`, nunca por debajo de 5 s, y deja de preguntar cuando la porra está finalizada) y la clasificación de `calcularClasificacion()`, así que lo que se ve es lo que pinta la app. Reglas del cálculo: `docs/architecture/data-model.md`, «Scoring de las porras».

- **Puntos** como cifra principal: `100 · (1 − error total)`, con un decimal y «pts» («65,8 pts»). 100 = acierto perfecto; el peor de la porra en las dos partes saca 0. Debajo, en `ink-muted`, los dos errores: «Bloque 0,6 % · Partidos 5,3 esc.».
- **Entrada** desde cada ficha del listado: «Seguir» (secundario) abre la pantalla; las porras finalizadas llevan la insignia «Finalizada» (bien) en vez de «Abierta»/«Cerrada», y «Resultados» en vez de «Seguir».
- **Seguir porra**, de arriba abajo:
  1. «← Porras» (fantasma), nombre como h1, insignias de tipo y «En directo» (aviso), y nº de participantes. «Finalizar porra» es el único botón primario, a la derecha (debajo en móvil); desactivado sin datos.
  2. `UltimaActualizacion` con hora y % escrutado («Sin actualizar desde…» si el directo está `stale`).
  3. Tres `Cifra`: Escrutado, Participantes y «Va ganando» (nombre + puntos). En móvil, 2 + 1 a lo ancho.
  4. `Tarjeta` «Clasificación» (3/5 en escritorio): una fila por participante con puesto («1.º»), nombre, errores y puntos. Cada fila se despliega (`<details>`, 44 px) y muestra la nota, su apuesta por opción con sigla y color, la diferencia con el real («+9», «−3», «=») y el bloque predicho. Al pie, cómo se puntúa en una frase.
  5. `Tarjeta` «Resultado ahora» (2/5): `Leyenda` con los escaños reales por opción y el bloque de la derecha («PP+VOX: 179 de 350»).
  - **Aún sin datos**: `EstadoVacio` «Aún sin datos» en lugar de cifras y tarjetas; la página se refresca sola con el polling de la app.
  - **Error de refresco**: `EstadoError` encima, sin quitar la última clasificación buena.
- **Finalizar**: al pulsar, aparece bajo la cabecera una `Tarjeta` «¿Finalizar la porra ahora?» (nunca `confirm()`) con el % escrutado, «No se puede deshacer», un aviso (aviso) si el escrutinio no ha llegado al 100 %, y «Cancelar» (fantasma) / «Sí, finalizar» (primario, «Finalizando…» mientras envía).
- Al confirmar, la app llama a `POST …/finalizar` y, si va bien (o si otra pestaña ya la había finalizado), pasa a «Resultados finales». Los errores (p. ej. «Aún no hay datos de escrutinio») salen dentro de la propia confirmación (PR-14).
- **Resultados finales**: cabecera con «Finalizada» (bien) y «Resultado con el 99,8 % escrutado, congelado a las 00:58:40». Podio de tres tarjetas (el 1.º con borde `ink`) con puesto, nombre, puntos grandes y nota; debajo, «Clasificación final» (la misma lista) y «Resultado final». Empates: comparten puesto y se ven los dos en el podio.

### Reglas comunes

- **Sin colores sueltos**: solo tokens. Los partidos llevan `colorPartido()` y siempre su sigla; «Regionalistas» y «Otros» van en el gris de `COLOR_OTROS`.
- **Un botón primario por pantalla.** Los destructivos van en variante peligro y piden confirmación en la propia página.
- **Formato es-ES** para números y horas (`src/lib/format.ts`).
- **A 390 px**, sin desplazamiento horizontal y con objetivos táctiles de 44 px como mínimo.

## Históricos (HI-01)

Maquetas vivas con ECharts y datos de 2023, en el grupo **Pantallas · Históricos** del sistema de diseño en Claude (https://claude.ai/artifact/UEDzHaZWpPiECSjeV4MNw2): página en escritorio y a 390 px, los tres estados de la evolución y la vista en tabla.

Contrato: `src/lib/historico/types.ts`. Geometría del hemiciclo: `src/lib/historico/hemiciclo.ts`. Datos y linajes: investigación HI-02 (`historico-data-sources.md`).

### `/historico`

De arriba abajo:

1. **Título** «Históricos» y una línea de contexto.
2. **Selector de convocatoria**: un grupo de opciones (`radiogroup`) con 6 botones, cada uno con la etiqueta corta en `secundario` («23J») y el año en seminegrita («2023»).
   - El activo, en `ink` con texto `plane`.
   - 3 columnas en móvil y 6 desde 640 px, sin desplazamiento horizontal.
   - La convocatoria va en la URL (`?eleccion=07-23`) para poder compartirla.
3. **Hemiciclo** (`Tarjeta` «Escaños en el Congreso»), en 3/5 del ancho en escritorio:
   - **350 puntos en 8 filas**, colocados con `posicionesHemiciclo(350)`. Se reparten en cuñas con `asignarEscanos()`, siguiendo el `ordenHemiciclo` de los linajes (de izquierda a derecha).
   - El diámetro del punto es ≈ 2,2 % del ancho (mínimo 5 px), con un borde de 1 px en el color de `surface`. Debajo, «350 · mayoría 176» en `ink-muted`.
   - **Dos vistas** con un conmutador de dos botones: «Como en 2023» (las candidaturas tal como se presentaron, con su sigla y color de entonces) y «Agrupado como hoy» (suma por equivalencia con 2026 mediante `agruparComoHoy()`, con una frase que explica la agrupación).
   - Una `Leyenda` con sigla y escaños, **siempre**.
   - **«Ver tabla»** (botón fantasma en el `extra`) cambia a la tabla accesible con estas columnas:
     - Partido (punto de color y sigla);
     - Escaños;
     - Var. (`formatDelta` frente a la convocatoria anterior, o «nuevo» si la marca no existía);
     - % de voto;
     - Hoy (una `Insignia` neutra con la equivalencia: «FA + Podemos + Compromís», «Junts», «Sin candidatura en 2026»).
4. **La convocatoria en cifras** (`Tarjeta`, 2/5 del ancho en escritorio):
   - `Cifra` en **2 columnas** siempre, porque los números de 8 cifras no caben en 3: participación (con variación en puntos frente a la anterior), abstención, censo, votos válidos, en blanco y nulos.
   - Debajo, separado por `line`: «PP 137 escaños · le faltaron 39 para la mayoría absoluta (176)».
5. **Escaños según el voto escrutado** (`Tarjeta` a todo el ancho):
   - Líneas de ECharts de 2 px, eje x de 0 a 100 % y eje y en escaños. Una línea discontinua `ink-muted` marca «Mayoría 176».
   - **Los 4 partidos con más escaños más «Resto»** (gris de «Otros»): nunca más de 5 líneas.
   - Etiqueta directa al final de cada línea («PP 137»), con recolocación anti-solape, y una `Leyenda` debajo.
   - Tooltip con cruz vertical. El texto de ejes y etiquetas usa los tokens del tema, leídos en ejecución.
   - **El origen de la serie se muestra siempre** en el `extra`:
     - `reconstruida_municipal`: `Insignia` de aviso «Reconstrucción con votos municipales», más una nota metodológica bajo la gráfica;
     - `real`: `Insignia` bien «Datos reales de la noche»;
     - `no_disponible`: en lugar de la gráfica, `EstadoVacio` «No hay serie de escrutinio para esta convocatoria».
6. Pie: «Fuente: Ministerio del Interior».

### Reglas del módulo

- Las siglas y colores son **los de cada convocatoria**: SUMAR en 2023, Unidas Podemos en 2019. La relación con hoy se dice con texto («Hoy: …»), no cambiando el color.
- El orden del hemiciclo es una **convención editorial fija** (`ordenHemiciclo` en `linajes.json`) y no se ordena por resultado.
- ECharts se carga solo en el cliente y con renderer SVG, para que el texto sea nítido y accesible. Cada gráfico lleva `role="img"` con un `aria-label` que resume los datos.

## Portada: dashboard general (DS-01)

La portada (`/`) deja de ser el pactómetro y pasa a ser el resumen de la noche. Maquetas vivas con ECharts, la geometría oficial y datos de ejemplo (2023 por provincia, 50 de 52 con datos), en el grupo **Pantallas · Portada** del sistema de diseño en Claude (https://claude.ai/artifact/UEDzHaZWpPiECSjeV4MNw2):
- escritorio y 390 px;
- detalle de provincia como modal y como hoja inferior;
- provincia sin datos;
- tabla accesible.

Contrato:
- `src/lib/dashboard/types.ts`: cabecera, provincia con líder, detalle de provincia, `liderProvincia()`, `opacidadPorVoto()` y `ESCALA_OPACIDAD`.
- `src/lib/partidos/orden.ts`: orden ideológico del 29N, el único sitio de configuración.

Hemiciclo: `src/lib/historico/hemiciclo.ts`.

### De arriba abajo

1. **Cabecera de la página**: h1 «Resultados», la línea «Elecciones generales · 29 de noviembre de 2026» y `UltimaActualizacion` a la derecha (debajo en móvil).
2. **Congreso** (`Tarjeta`, 3/5 del ancho en escritorio):
   - Hemiciclo de 350 puntos (igual que en Históricos), con los partidos en **orden ideológico** (`ordenarIdeologicamente`). Los escaños aún sin asignar van en `surface-2` con borde `line`.
   - Una **línea discontinua vertical en el centro** marca dónde cae el escaño 176, con el texto «Mayoría: 176» debajo.
   - En el `extra`, «335 de 350 asignados».
   - `Leyenda` ordenada por escaños (sigla + número).
3. **Escrutinio** (`Tarjeta`, 2/5 del ancho; en móvil, rejilla de 2 columnas):
   - `Cifra` grande «Escrutado»;
   - «Circunscripciones: 50 de 52 con datos»;
   - «Participación» con la variación en puntos frente a 2023.
4. **Provincias** (`Tarjeta` a todo el ancho; el mapa, con un máximo de 768 px y centrado):
   - **Mapa** ECharts `series-map` con el TopoJSON oficial (`properties.name` = `scopeId`).
     - Color: el del **partido con más escaños** en la provincia. Si empatan en escaños, el más votado (`liderProvincia`, que marca `empateEnEscanos`).
     - **Opacidad** según su % de voto, en **4 escalones**: < 30 % (0,4) · 30–40 % (0,6) · 40–50 % (0,8) · ≥ 50 % (1).
     - Escalones discretos para que la leyenda se lea, con muestras en `ink` a esas opacidades más «Sin datos».
   - **Sin datos** (antes de su primer voto, como Canarias en la primera hora): relleno `surface-2` con borde `ink-muted`, para que se vea en los dos temas.
   - **Ceuta y Melilla** (1 escaño cada una) se pintan igual que el resto. En el mapa son pequeñas, así que la tabla es el acceso garantizado.
   - **Canarias** va en el recuadro de los mapas oficiales.
   - Tooltip: provincia, partido, «escaños de N» y % de voto, más «Empate en escaños: desempata por votos» cuando toca.
   - **«Ver tabla»** (alternativa accesible): provincia, quién lidera (punto + sigla + %), escaños del líder sobre los que hay en juego y % escrutado. Cada fila se abre con clic o con Intro.
   - Pie con la regla de color y «Fuente: Ministerio del Interior».
   - En móvil el mapa no hace zoom ni arrastra (`roam: false`), así que el dedo sigue desplazando la página.
5. **Detalle de provincia** (al pulsar provincia o fila):
   - **Modal centrado** en escritorio (`max-w-lg`, `radius-xl`); **hoja inferior** en móvil (esquinas superiores `radius-2xl`, asa de 40×4 px, como máximo el 85 % del alto). Fondo `bg-scrim`.
   - Contenido:
     - nombre (h2) e `Insignia` «37 escaños en juego»;
     - botón cerrar de 44 px;
     - `Cifra` «Escrutado» y «Participación» (con la variación frente a 2023);
     - tabla: partido, votos, %, escaños y «vs. 2023» (variación de escaños o «nuevo»);
     - pie con la fuente.
   - Sin datos: `EstadoVacio` «Aún no hay votos escrutados», que en Canarias explica que cierran una hora más tarde.
   - Comportamiento (DS-06): foco atrapado, Esc cierra y `?provincia=<código>` en la URL, de modo que «atrás» lo cierra.

### Decisiones pendientes (para el humano)

- **Nombre de la pestaña:** propuesta, «Resultados».
- **`/mapa`:** propuesta, quitar la pestaña, porque el mapa ya está en la portada, y conservar la ruta para el detalle municipal (`/mapa/<provincia>`), enlazado desde el detalle de provincia. *Estado (G-02):* la pestaña sigue; `/mapa` muestra el mismo mapa y el mismo detalle de provincia que la portada, y `/mapa/<código>` abre ese detalle. El detalle municipal no está hecho.
- **Orden ideológico**, en `src/lib/partidos/orden.ts`: Podemos · FA · Compromís · UPC · EH Bildu · ERC · BNG · PSOE · Teruel Existe · EAJ-PNV · CCa · Junts · UPN-PP · PP · VOX · SALF. Es una convención editorial.

## Página 404 (G-01)

`src/app/not-found.tsx`: la ven las rutas que no existen y cualquier `notFound()`. Responde con estado 404 y va dentro del layout, con la cabecera y el tema.

- «404» grande en `ink-muted` (decorativo, `aria-hidden`), h1 «Esta página no existe» y una línea de explicación.
- Un único primario, «Ir a <portada>», a ancho completo en móvil. La etiqueta sale de `NAV_ITEMS`, así que sigue al nombre de la pestaña.
- Debajo, separadas por `line`, el resto de secciones de `NAV_ITEMS` como enlaces secundarios de 44 px.
- Solo componente de servidor: Next la envía con todas las rutas.

## Pactómetro (PM-01)

Módulo propio en `/pactometro`, separado de la portada. Toma el **formato** de los pactómetros televisivos de las noches electorales: un semicírculo con la mayoría absoluta marcada en el centro, que se llena con los escaños de los partidos que suman. No usa marca, logos, tipografías ni colores de ninguna cadena.

Maquetas vivas con ECharts y el resultado de 2023, en el grupo **Pantallas · Pactómetro** del sistema de diseño en Claude (https://claude.ai/artifact/UEDzHaZWpPiECSjeV4MNw2): escritorio, 390 px, pantalla grande y los cuatro desenlaces. Contrato de estado: `src/lib/pactometro/types.ts`. La lógica es PM-02 y la página, PM-03.

### Pantalla

1. **Cabecera:**
   - h1 «Pactómetro» y la línea «¿Quién suma 176? Elige qué vota cada partido en la investidura.»;
   - botón secundario «Pantalla grande»;
   - **origen de los escaños** con un conmutador de dos botones: «Escrutinio en directo» / «Resultado de 2023».
   - En directo se añade una `Insignia` de aviso «Provisional · 62,4 % escrutado» con «Los escaños pueden cambiar hasta el final del escrutinio.».
2. **Medidor** (`Tarjeta`, 3/5 del ancho en escritorio): semidonut de ECharts (`pie` de 180° a 0°, radio interior 62 %), con 2 px de separación en el color de `surface` entre partidos.
   - **Sí** se llena **desde el extremo izquierdo** hacia el centro.
   - **No** se llena **desde el extremo derecho** hacia el centro, con los colores al 55 % de opacidad para distinguir bloques.
   - Ambos van en orden ideológico (`ordenarIdeologicamente`).
   - Abstenciones y sin decidir quedan en el hueco central, en `surface-2`.
   - **Marca de 176:** línea vertical `ink` de 2 px en lo alto del arco, con «176» encima.
   - En el centro, los **síes** en grande (`cifra-principal`) y debajo «síes · N noes · N abst.».
   - Debajo, el **desenlace** (`role="status"`), siempre con insignia y frase:
     - **primera votación** (sí ≥ 176): `Insignia` bien;
     - **segunda votación** (no llega a 176, pero sí > no): `Insignia` aviso, con cuántos faltan;
     - **no sale** (sí ≤ no): `Insignia` error.
   - Sin nada decidido: «Elige qué vota cada partido o prueba un pacto rápido.»
3. **Pactos rápidos** (`Tarjeta`): botones secundarios `sm` con los pactos de `PACTOS_PREDEFINIDOS` y «Reiniciar» (fantasma). Un pacto pone a sus partidos en Sí y al resto en No.
4. **Partidos** (`Tarjeta`, 2/5 del ancho; debajo en móvil), con el `extra` «Toca Sí, Abst. o No»:
   - una fila por partido en orden ideológico: punto de color, sigla y escaños;
   - **un grupo de tres botones** (`radiogroup`) «Sí · Abst. · No», de 44 px de alto. El activo va en `ink` con texto `plane`; **volver a tocarlo lo deja sin decidir**.
   - Nada se arrastra: todo es con un toque.
5. Pie con «Datos de…», la nota del enlace compartible y la fuente.

### Pantalla grande (para proyectar)

Se activa con `?pantalla=1` o con el botón. Sin controles ni navegación:
- título «Pactómetro · <pacto o selección>» e `Insignia` con el origen;
- medidor de hasta 1024 px de ancho, con los síes en 72 px;
- el desenlace en 20 px;
- debajo, dos columnas: «Sí · N» con sus partidos a la izquierda y «No · N» a la derecha.

### Comportamiento

- **Animación:** el arco cambia en 400 ms; con `prefers-reduced-motion` no hay animación.
- **URL compartible:** `?si=PSOE,FA&no=PP,VOX&abs=JUNTS&origen=2023&pantalla=1`, con las siglas de `SIGLAS_URL`. Las desconocidas se ignoran (PM-02).
- **En directo**, si cambian los escaños, la selección se mantiene y el medidor se recalcula. Un partido que se queda sin escaños sigue en la lista con 0.
- La accesibilidad del medidor es un `aria-label` con síes, noes y abstenciones; la lista de partidos es la alternativa en texto.

## Móvil (HT-07)

Todo se diseña primero a **390 px**. Estas reglas las comprueba `e2e/movil.spec.ts` en todas las rutas y en los dos temas:

- **Sin desplazamiento horizontal de la página.** Las tablas anchas van dentro de su propio contenedor con `overflow-x-auto`, o pasan a fichas apiladas en móvil (como los umbrales de /estado).
- **Objetivos táctiles de 44 px como mínimo** (`min-h-11` o `size-11`): pestañas, marca y botón de tema de la cabecera, `Boton` normal y filas interactivas. Desde `sm` pueden bajar a 36 px (`sm:min-h-9`), donde se usa ratón. Solo las acciones secundarias en listas densas usan `Boton tamano="sm"` (36 px) también en móvil.
- **Cabecera:** marca y botón de tema arriba. Debajo, **una columna por sección** (`gridTemplateColumns: repeat(n, 1fr)`), para que las pestañas llenen la fila aunque cambie el número de secciones.
- **Campos de texto a 16 px**, para que iOS no haga zoom al enfocar (`CampoTexto`).
- **Gráficos y mapa:** sin zoom ni arrastre (`roam: false`), para que el dedo siga desplazando la página. Cada uno tiene su vista en tabla.
- **Modales:** en móvil son hojas inferiores (máximo 85 % del alto, con asa) sobre `bg-scrim`.
- Para auditar a mano: `npm run start:mock` y abre las rutas en el modo de dispositivo del navegador a 390 × 844.
