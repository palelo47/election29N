Campo de formulario: etiqueta, campo, ayuda, contador de caracteres y error.

- Texto del campo a 16 px, para que el móvil no haga zoom al enfocar. Borde `line`; con error, borde `critical` y mensaje en `critical-ink` con icono.
- `max` muestra el contador «12/280» y corta en el máximo. Úsalo en nombre (40) y nota (280).
- Los campos opcionales dicen «(opcional)»; los obligatorios no llevan asterisco.
- `tipo="textarea"` para la nota; `tipo="password"` para el código de admin; `tipo="datetime-local"` para el cierre.
- El mensaje de error dice qué corregir («Escribe un nombre de 2 a 40 caracteres»), no «Campo inválido».
