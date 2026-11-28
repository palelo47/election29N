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

Formato (`src/lib/format.ts`): `formatNumero`, `formatPorcentaje`, `formatDelta` y `formatHora` (hora peninsular). Dan el mismo resultado en servidor y cliente, así que no causan errores de hidratación.

## Layout

- Cabecera fija. En móvil: la marca y el botón de tema arriba, y las tres secciones públicas (Pactómetro, Históricos, Mapa) en una fila de pestañas iguales. Desde `sm`, todo en una fila. Las porras no están en la navegación.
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
