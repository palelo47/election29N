Fila para repartir escaños en una porra: color + sigla, botones −/+ de 44 px y un campo numérico para teclear la cifra.

- El color sale de `colorPartido()` y **la sigla va siempre al lado**. Desde 640 px se añade el nombre completo debajo, en `ink-muted`.
- El campo abre el teclado numérico (`inputMode="numeric"`) y limita el valor a 0…`max`. «−» se desactiva en 0 y «+» en el máximo.
- Las filas van en una `Tarjeta`, separadas por `line`, en el orden fijo del tipo de porra (nunca ordenadas por valor).
