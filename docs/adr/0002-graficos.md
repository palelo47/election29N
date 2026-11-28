# ADR 0002: Apache ECharts para los gráficos

- **Estado:** aceptada
- **Fecha:** 28/11/2026

## Contexto

Gráficos que necesitamos:
- **Pactómetro:** hemiciclo de 350 escaños y barras apiladas de bloques con la línea de mayoría absoluta (176).
- **Histórico:** comparación de votos y escaños por convocatoria.
- **Porra:** comparación de apuestas contra el resultado.

Además, el mapa (ADR 0003) necesita una librería de mapas, y conviene que sea la misma para no cargar dos.

## Decisión

**Apache ECharts** (`echarts`, más un wrapper fino propio o `echarts-for-react`), con importaciones modulares (`echarts/core` y solo los gráficos que usemos) para reducir el peso.

- El hemiciclo se dibuja con una serie `pie` de media circunferencia o una `custom` de puntos.
- Se carga solo en el cliente (`dynamic(() => import(...), { ssr: false })`).
- Los colores de partido vienen del catálogo oficial (`getPartidosColorAgrup`), ajustados por el sistema de diseño.

## Alternativas descartadas

- **D3 + SVG propio:** pesa menos y da control total, pero cuesta más tiempo de desarrollo, que es lo que no tenemos.
- **Recharts:** cómodo para barras y líneas, pero no tiene mapas ni hemiciclo, así que habría que añadir otra librería.
- **Chart.js:** tampoco tiene mapas.

## Consecuencias

- Un solo modelo mental para gráficos y mapa, con tooltips, animación y comportamiento táctil incluidos.
- ECharts pesa unos 300–400 KB minificado con tree-shaking. Se carga de forma diferida y no bloquea la primera pintura.
