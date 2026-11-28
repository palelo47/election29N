Etiqueta corta sobre `surface-2` para indicar un modo o un estado: «Simulación · 2023», «Directo», «Operativo», «Degradado: último dato bueno».

- `tono="neutro"` (por defecto): modos y etiquetas, en `ink`. Sin icono.
- `tono="bien" | "aviso" | "error"`: solo para la salud del dato o del sistema. Llevan su icono en `good`, `warning` o `critical` y el texto en su `*-ink`. Nunca se usan para partidos ni para resultados.
- Va junto al título de la `Tarjeta` o en la cabecera de un panel. Texto en `pie` (12 px, seminegrita) y radio `radius-full`.
