import { MapaProvinciasLive } from "@/features/mapa";

interface MapaPageProps {
  params: Promise<{ ambito?: string[] }>;
}

export default async function MapaPage({ params }: MapaPageProps) {
  const { ambito } = await params;
  const scopeLabel =
    ambito && ambito.length > 0 ? ambito.join(" / ") : "España (52 circunscripciones)";
  const seleccionada = ambito?.[0] ?? null;

  return (
    <section className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Mapa</h1>
        <p className="text-sm text-ink-muted">
          Resultados por circunscripción al Congreso. Ámbito actual:{" "}
          <span className="font-medium text-ink">{scopeLabel}</span>.
        </p>
      </header>
      <MapaProvinciasLive provinciaSeleccionadaId={seleccionada} />
    </section>
  );
}
