Leyenda de series: una muestra de color (`radius-sm`, anillo `line`) seguida de la sigla en `ink` y, si se quiere, el valor en `ink-muted`.

- Es obligatoria en cualquier gráfico con dos o más partidos: la identidad nunca va solo en el color.
- `elementos`: `{ id, etiqueta, color, valor? }`, con el color sacado de `colorPartido()` y en el mismo orden que el gráfico (por votos o escaños).
- `titulo`: el nombre accesible del grupo («Escaños por partido»).
- Se reparte en varias líneas (`flex-wrap`), con huecos `space-4` × `space-1.5`.
