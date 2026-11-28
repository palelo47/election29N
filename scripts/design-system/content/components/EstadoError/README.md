Error recuperable: icono de error en `critical`, título en `critical-ink`, explicación en `ink-muted` y botón «Reintentar» opcional.

- `titulo`: por defecto, «No se han podido cargar los datos».
- `children`: qué ha pasado y qué se muestra («La fuente oficial no responde. Se muestra el último dato bueno.»).
- `onReintentar`: si se pasa, aparece el botón (borde `line`, `radius-md`).
- Lleva `role="alert"`. El color nunca va solo: siempre hay icono y texto.
