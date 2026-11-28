import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Cargando } from "@/components/ui";
import { ProvinciasPortada } from "@/features/portada";
import { PARAMETRO_PROVINCIA } from "@/features/portada/parametros";

interface MapaPageProps {
  params: Promise<{ ambito?: string[] }>;
}

/**
 * Mapa de las 52 circunscripciones con el mismo detalle de provincia que la portada.
 * `/mapa/<código INE>` (p. ej. `/mapa/28`) abre directamente ese detalle (`?provincia=28`).
 */
export default async function MapaPage({ params }: MapaPageProps) {
  const { ambito } = await params;
  const codigo = ambito?.[0];
  if (codigo) {
    redirect(
      /^\d{1,2}$/.test(codigo)
        ? `/mapa?${PARAMETRO_PROVINCIA}=${codigo.padStart(2, "0")}`
        : "/mapa",
    );
  }

  return (
    <section className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Mapa</h1>
        <p className="text-sm text-ink-muted">
          Resultados por circunscripción al Congreso. Pulsa una provincia para ver su detalle.
        </p>
      </header>
      {/* useSearchParams (?provincia=) necesita un límite de Suspense en páginas estáticas. */}
      <Suspense fallback={<Cargando etiqueta="Cargando mapa de provincias…" alto="h-80" />}>
        <ProvinciasPortada />
      </Suspense>
    </section>
  );
}
