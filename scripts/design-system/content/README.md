Dashboard para seguir en directo la noche de las elecciones generales del **29 de noviembre de 2026**. Tiene tres secciones públicas (**Pactómetro**, **Históricos** y **Mapa**), las **Porras**, a las que se entra solo con un enlace directo (`/porras/<uuid>`), su **administración** (`/porras/admin`) y una página interna de **Estado**. Se consulta sobre todo en el **móvil**, de pie y con prisa, desde las 21:00, cuando se publican los primeros resultados. La porra se cierra a las 20:00.

## Principios

- **Neutralidad.** Ningún color, palabra ni orden debe favorecer a un partido. El sistema no tiene color de marca: el acento es `ink`. Cualquier tono propio se confundiría con un partido.
- **El dato primero.** Lo primero que se ve es la cifra (escaños, % escrutado) y justo después su frescura (`UltimaActualizacion`). La decoración no tiene sitio.
- **Se lee igual en los dos temas.** Claro y oscuro tienen el mismo peso. El tema sigue al sistema y el botón `ThemeToggle` lo fija.

## Contenido y tono

- Español de España, en tono informativo y neutro. Cuando hay que dirigirse a quien lee, de tú. Sin emoji y sin exclamaciones.
- **Mayúscula solo al inicio de la frase**: «Escaños por partido», no «Escaños Por Partido». Las siglas de partido se escriben tal como vienen en el catálogo oficial de Interior (`PP`, `PSOE`, `EH BILDU`, `JxCat`…).
- **Números en formato es-ES**, siempre con `formatNumero`, `formatPorcentaje`, `formatDelta` y `formatHora`:
  - miles con punto y decimales con coma: `24.952.447`, `45,3 %`;
  - espacio no separable antes de `%`;
  - variaciones con signo: `+4`, `−3` (signo menos U+2212), `=` sin cambio, `−3,8 p.` en puntos porcentuales;
  - hora peninsular con segundos: `21:34:05`.
- Los mensajes de estado dicen qué pasa y qué se muestra. Ejemplos reales:
  - «Aún no hay resultados. Los primeros datos llegan a las 21:00.»
  - «No se han podido cargar los datos. La fuente oficial no responde. Se muestra el último dato bueno.»
  - «Sin actualizar desde 21:30:00».
- Una variación de escaños o de voto **no es buena ni mala**: va en tinta neutra con ▲ o ▼, nunca en verde o rojo.

## Color

- Página sobre `plane`, tarjetas y gráficos sobre `surface`, rellenos sutiles en `surface-2`. Texto principal en `ink` y secundario en `ink-muted`. Bordes, rejilla y separadores en `line`.
- **Colores de partido** (`partido-*`): son el color oficial del catálogo de Interior, ajustado lo mínimo para contrastar 3:1 con `surface` en cada tema. En la app los calcula `colorPartido(agrupacion, colorOficial, tema)`, y los tokens `partido-*` son la referencia de los principales. Reglas:
  - identifican a un partido en un gráfico, una muestra o un chip, **siempre con su sigla al lado**: varios se confunden entre sí: EH BILDU con ERC con daltonismo, y PSOE con ERC incluso con visión normal;
  - nunca colorean texto: la sigla va en `ink`;
  - el texto encima de un relleno de partido lo elige `colorTextoSobre()`, blanco o casi negro;
  - el orden de los partidos lo da el dato (votos o escaños), nunca una preferencia.
- **Estado** (`good`, `warning`, `critical` y sus `*-ink` para texto): reservados para salud del dato y errores. Siempre van con icono y texto, y nunca pintan un partido ni una serie.
- Pestaña activa: relleno `ink` con texto `plane`. Foco: anillo de 2 px en `focus`, separado 2 px.

## Tipografía

- Una sola familia: la del sistema (`sans`). No hay tipografía propia, para que la primera pintura en el móvil sea inmediata.
- Toda cifra va en **tabular-nums** para que no baile al actualizarse.
- Estilos:
  - `cifra-principal` (48 px, 36 px en móvil): la cifra que manda en una vista;
  - `cifra` (30 px, 24 px en móvil): escaños, participación;
  - `titulo-pagina`: h1 de cada sección;
  - `titulo-tarjeta`: h2 de una `Tarjeta`;
  - `cuerpo`: texto corrido;
  - `secundario` (14 px, en `ink-muted`): etiquetas, leyendas, navegación y horas;
  - `pie` (12 px): siglas dentro de chips.

## Espacio, forma y profundidad

- Escala de 4 px (`space-1` … `space-8`).
  - Página: margen lateral `space-4` y ancho máximo `ancho-maximo` (1152 px).
  - Tarjetas: padding `space-4`, `space-5` desde `corte-sm`.
  - Rejillas de cifras: hueco `space-4`.
- Radios: `radius-xl` en tarjetas, `radius-lg` en estados, `radius-md` en botones y pestañas, `radius-sm` en muestras y chips, `radius-full` en el punto de partido.
- **Profundidad con bordes, no con sombras**: una `Tarjeta` es `surface` con borde `line` de 1 px. La cabecera es fija, con `plane` al 90 % y desenfoque detrás.
- Movimiento: solo el pulso del esqueleto de carga (`Cargando`). Se respeta `prefers-reduced-motion`.

## Composición

- **Móvil primero.**
  - Cabecera: marca y `ThemeToggle` arriba; debajo, las tres secciones en pestañas iguales.
  - Desde `corte-sm` (640 px), todo en una fila.
  - Nunca hay desplazamiento horizontal.
- Cada vista abre con su `titulo-pagina`. Debajo van las `Tarjeta` con las cifras clave (`Cifra` en rejilla de 2 columnas en móvil, 3 en escritorio) y su `UltimaActualizacion` en el hueco de la derecha del título.
- Antes de las 21:00 se muestra `EstadoVacio` con la hora de los primeros datos. Si la fuente falla, se mantiene el último dato con `UltimaActualizacion desactualizado` y, si no hay nada, `EstadoError`.

## Porras y formularios

- Las porras **no salen en la navegación**: el público entra por `/porras/<uuid>` y el admin por `/porras/admin`.
- Formularios de una columna a 390 px. Usa `CampoTexto` para los campos, `FilaEscanos` para repartir escaños y `ContadorReparto` en una barra inferior fija junto al `Boton` primario.
- **Un botón primario por pantalla.** Lo destructivo va en variante peligro y pide confirmación en la propia página.
- Nunca enseñes a un participante cuánta gente ha participado ni qué han votado otros.
- Maquetas en los grupos **Pantallas · Porras** y **Pantallas · Admin**.

## Iconografía

- No hay librería de iconos. Los pocos que hay son SVG en línea de 24×24, con `currentColor`, a 16–20 px:
  - luna y sol del `ThemeToggle`, con trazo de 2 px;
  - círculo de error y triángulo de aviso, rellenos.
- Las variaciones usan los glifos ▲ ▼ a 12 px. Sin emoji.
- No hay logotipo: la marca es el texto «Elecciones 29N» en `titulo-tarjeta`.

## Pantallas

Las capturas de cada sección están en el grupo de recursos **Pantallas**, tomadas en modo simulación a mitad del escrutinio. Son la referencia de cómo se combinan los componentes.
