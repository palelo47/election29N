import type { Metadata } from "next";
import {
  Cargando,
  Cifra,
  EstadoError,
  EstadoVacio,
  Leyenda,
  Tarjeta,
  UltimaActualizacion,
} from "@/components/ui";
import { formatDelta, formatNumero, formatPorcentaje } from "@/lib/format";
import { colorPartido, colorTextoSobre, type Tema } from "@/lib/partidos/colores";

export const metadata: Metadata = {
  title: "Sistema de diseño · Elecciones 29N",
  robots: { index: false },
};

// Partidos principales del catálogo oficial 2026 del Congreso (colores oficiales), solo para la muestra.
const PARTIDOS_MUESTRA = [
  { agrupacion: "7", siglas: "PP", color: "#0556a1" },
  { agrupacion: "1", siglas: "PSOE", color: "#e11318" },
  { agrupacion: "6", siglas: "VOX", color: "#1EC118" },
  { agrupacion: "12", siglas: "PODEMOS", color: "#8A64E9" },
  { agrupacion: "43", siglas: "ERC", color: "#FF4D5A" },
  { agrupacion: "42", siglas: "JxCat", color: "#00C5B3" },
  { agrupacion: "133", siglas: "EH BILDU", color: "#8CB500" },
  { agrupacion: "70", siglas: "EAJ-PNV", color: "#288a59" },
  { agrupacion: "109", siglas: "BNG", color: "#76b2e1" },
  { agrupacion: "28", siglas: "CCa", color: "#E8C900" },
  { agrupacion: "3", siglas: "SALF", color: "#9D4F2A" },
] as const;

const TOKENS = [
  ["plane", "Fondo de página"],
  ["surface", "Superficie"],
  ["surface-2", "Superficie 2"],
  ["ink", "Texto"],
  ["ink-muted", "Texto secundario"],
  ["line", "Línea"],
  ["good", "Estado: bien"],
  ["warning", "Estado: aviso"],
  ["critical", "Estado: error"],
] as const;

function Panel({ tema }: { tema: Tema }) {
  const partidos = PARTIDOS_MUESTRA;
  return (
    <div
      data-theme={tema === "oscuro" ? "dark" : "light"}
      className="space-y-4 rounded-2xl bg-plane p-3 text-ink sm:p-4"
    >
      <h2 className="text-lg font-semibold">Tema {tema}</h2>

      <Tarjeta titulo="Tokens">
        <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {TOKENS.map(([token, nombre]) => (
            <li key={token} className="flex items-center gap-2">
              <span
                className="inline-block size-5 rounded ring-1 ring-line"
                style={{ backgroundColor: `var(--${token})` }}
              />
              <span>
                {nombre} <code className="text-xs text-ink-muted">--{token}</code>
              </span>
            </li>
          ))}
        </ul>
      </Tarjeta>

      <Tarjeta
        titulo="Cifras"
        extra={<UltimaActualizacion fecha="2026-11-29T20:34:05Z" porcEscrutado={45.27} />}
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Cifra etiqueta="Escrutado" valor={formatPorcentaje(45.27)} tamano="lg" />
          <Cifra
            etiqueta="Participación"
            valor={formatPorcentaje(66.59)}
            delta={formatDelta(-3.81, { pct: true })}
            detalle="vs. 2023"
          />
          <Cifra etiqueta="Votos válidos" valor={formatNumero(24688087)} />
          <Cifra
            etiqueta="PP"
            color={colorPartido("7", "#0556a1", tema)}
            valor="137"
            delta={formatDelta(4)}
            detalle="vs. 2023"
          />
          <Cifra
            etiqueta="PSOE"
            color={colorPartido("1", "#e11318", tema)}
            valor="121"
            delta={formatDelta(-3)}
            detalle="vs. 2023"
          />
          <Cifra
            etiqueta="VOX"
            color={colorPartido("6", "#1EC118", tema)}
            valor="33"
            delta={formatDelta(0)}
          />
        </div>
      </Tarjeta>

      <Tarjeta titulo="Colores de partido (ajustados a 3:1)">
        <Leyenda
          titulo="Partidos"
          elementos={partidos.map((p) => ({
            id: p.agrupacion,
            etiqueta: p.siglas,
            color: colorPartido(p.agrupacion, p.color, tema),
          }))}
        />
        <div className="mt-4 flex flex-wrap gap-0.5">
          {partidos.map((p) => {
            const fondo = colorPartido(p.agrupacion, p.color, tema);
            return (
              <span
                key={p.agrupacion}
                className="rounded px-2 py-1 text-xs font-medium"
                style={{ backgroundColor: fondo, color: colorTextoSobre(fondo) }}
              >
                {p.siglas}
              </span>
            );
          })}
        </div>
      </Tarjeta>

      <Tarjeta titulo="Estados">
        <div className="space-y-3">
          <Cargando alto="h-16" />
          <EstadoError>La fuente oficial no responde. Se muestra el último dato bueno.</EstadoError>
          <EstadoVacio titulo="Aún no hay resultados">
            Los primeros datos llegan a las 21:00.
          </EstadoVacio>
          <UltimaActualizacion fecha="2026-11-29T20:30:00Z" porcEscrutado={41.9} desactualizado />
        </div>
      </Tarjeta>
    </div>
  );
}

export default function MuestraPage() {
  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Sistema de diseño</h1>
        <p className="text-sm text-ink-muted">
          Componentes base en los dos temas. Página interna, no enlazada en la navegación.
        </p>
      </header>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel tema="claro" />
        <Panel tema="oscuro" />
      </div>
    </div>
  );
}
