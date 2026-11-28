Botón del sistema: neutro, con altura táctil de 44 px y estado de carga para evitar el doble envío.

- `variante="primario"` (relleno `ink`, texto `plane`): la acción principal de la vista. **Una por pantalla** («Enviar participación», «Entrar», «Crear porra»).
- `variante="secundario"` (borde `line` sobre `surface`): acciones normales («Copiar enlace», «Editar»).
- `variante="peligro"` (texto `critical-ink`): borrar o cerrar. Pide confirmación en la propia página: el navegador del artefacto no muestra `confirm()`.
- `variante="fantasma"`: acciones discretas («Cancelar», «Salir»).
- `tamano="sm"` (36 px) solo en filas de listas densas. `cargando` desactiva el botón y cambia el texto («Enviando…»).
