interface MapaPageProps {
  params: Promise<{ ambito?: string[] }>;
}

export default async function MapaPage({ params }: MapaPageProps) {
  const { ambito } = await params;
  const scopeLabel =
    ambito && ambito.length > 0 ? ambito.join(" / ") : "España (circunscripciones)";

  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-bold tracking-tight">Mapa</h1>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Sección en construcción: mapa electoral por circunscripción y municipio. Ámbito actual:{" "}
        <span className="font-medium">{scopeLabel}</span>.
      </p>
    </section>
  );
}
