Diálogo modal: hoja inferior en móvil y ventana centrada desde 640 px, sobre `bg-scrim`.

- Usa `<dialog>` nativo con `showModal()`. El resto de la página queda inerte, el foco entra en el contenido y vuelve al cerrar, y **Esc** cierra.
- Se cierra también con el botón de 44 px (`aria-label="Cerrar"`) o pulsando fuera del panel.
- `titulo` es el h2 y da nombre al diálogo. `subtitulo` va debajo (p. ej. una `Insignia` «37 escaños en juego»).
- En móvil, la hoja ocupa todo el ancho, mide como máximo el 85 % del alto, lleva un asa de 40×4 px y su contenido se desplaza dentro. En escritorio: `max-w-lg` y `radius-xl`.
- Si el contenido se puede enlazar (como el detalle de provincia), su estado va en la URL (`?provincia=28`) para que «atrás» lo cierre.
