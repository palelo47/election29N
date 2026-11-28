import { MapaProvinciasLive } from "@/features/mapa";
import { LiveEscrutinioPanel } from "@/features/pactometro/live-escrutinio-panel";

export default function PactometroPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">Pactómetro</h1>
        <p className="text-sm text-ink-muted">
          Hemiciclo del Congreso (350 escaños), calculadora de mayorías y seguimiento del escrutinio
          en directo.
        </p>
      </div>
      <LiveEscrutinioPanel />
      <MapaProvinciasLive />
    </section>
  );
}
