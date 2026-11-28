Cabecera fija de la app: la marca «Elecciones 29N», las cuatro secciones y el botón de tema.

- **Móvil:** la marca y `ThemeToggle` van arriba; debajo, Pactómetro · Históricos · Mapa · Porra en cuatro pestañas iguales. Desde `corte-sm` (640 px), todo en una fila.
- **Pestaña activa:** relleno `ink` y texto `plane`. Las demás van en `ink-muted`, con hover en `surface-2`.
- **Fondo:** `plane` al 90 %, con desenfoque y borde inferior `line`.
- En la app la sección activa sale de la ruta (`usePathname`). En la vista previa se fija con `window.E29N_RUTA`.
- No lleva props. Las secciones están en `NAV_ITEMS` (`src/components/nav-items.ts`).
