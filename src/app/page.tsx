import { MapaProvinciasLive } from "@/features/mapa";
import { CabeceraResultados } from "@/features/portada";

export default function ResultadosPage() {
  return (
    <section className="space-y-6">
      <CabeceraResultados />
      <MapaProvinciasLive />
    </section>
  );
}
