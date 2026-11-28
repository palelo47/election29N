import { Suspense } from "react";
import { Cargando } from "@/components/ui";
import { CabeceraResultados, ProvinciasPortada } from "@/features/portada";

export default function ResultadosPage() {
  return (
    <section className="space-y-6">
      <CabeceraResultados />
      {/* useSearchParams (?provincia=) necesita un límite de Suspense en páginas estáticas. */}
      <Suspense fallback={<Cargando etiqueta="Cargando mapa de provincias…" alto="h-80" />}>
        <ProvinciasPortada />
      </Suspense>
    </section>
  );
}
