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

Formato (`src/lib/format.ts`): `formatNumero`, `formatPorcentaje`, `formatDelta` y `formatHora` (hora peninsular). Dan el mismo resultado en servidor y cliente, así que no causan errores de hidratación.

## Layout

- Cabecera fija. En móvil: la marca y el botón de tema arriba, y las cuatro secciones en una fila de pestañas iguales. Desde `sm`, todo en una fila.
- El contenido tiene un ancho máximo de `6xl` con 16 px de margen lateral y nunca desplaza en horizontal (comprobado a 390 px).
