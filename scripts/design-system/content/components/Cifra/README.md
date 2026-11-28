Cifra destacada (stat tile): etiqueta, valor grande y, si hace falta, su variación frente a una referencia.

- `etiqueta`: qué mide («Escrutado», «Participación» o la sigla del partido). Va en `secundario`.
- `valor`: ya formateado con `formatNumero` o `formatPorcentaje`. Va en `cifra`, o en `cifra-principal` con `tamano="lg"`. Siempre en tabular-nums.
- `delta`: ya formateado con `formatDelta` (`+4`, `−3`, `=`, `−3,8 p.`). Va en `ink` con ▲ o ▼. **Nunca en verde ni en rojo**: subir o bajar no es bueno ni malo.
- `detalle`: la referencia («vs. 2023», «de 350»).
- `color`: punto `radius-full` con el color del partido (`colorPartido()`). Solo junto a una sigla en `etiqueta`.
- Ponlas en rejilla de 2 columnas en móvil y 3 en escritorio, con hueco `space-4`. Solo una `tamano="lg"` por vista.
