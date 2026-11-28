export interface ElementoLeyenda {
  id: string;
  /** Sigla o nombre: la identidad nunca va solo en el color. */
  etiqueta: string;
  color: string;
  /** Valor opcional ya formateado ("137", "33,1 %"). */
  valor?: string;
}

interface LeyendaProps {
  elementos: readonly ElementoLeyenda[];
  /** Nombre accesible del grupo ("Partidos", "Escaños por partido"). */
  titulo?: string;
  className?: string;
}

/** Leyenda de series: muestra de color + sigla (+ valor), en tinta de texto. */
export function Leyenda({ elementos, titulo = "Leyenda", className = "" }: LeyendaProps) {
  return (
    <ul
      aria-label={titulo}
      className={`flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-ink-muted ${className}`}
    >
      {elementos.map((e) => (
        <li key={e.id} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block size-2.5 shrink-0 rounded-sm ring-1 ring-line"
            style={{ backgroundColor: e.color }}
          />
          <span className="text-ink">{e.etiqueta}</span>
          {e.valor && <span className="tabular-nums">{e.valor}</span>}
        </li>
      ))}
    </ul>
  );
}
