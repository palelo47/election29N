import type { Metadata } from "next";
import { EstadoInternoPanel } from "@/features/estado/estado-interno-panel";

export const metadata: Metadata = {
  title: "Estado interno · Elecciones 29N",
  description: "Observabilidad de la ingesta en directo y umbrales del plan gratuito.",
  robots: { index: false, follow: false },
};

export default function EstadoInternoPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Estado interno y consumo</h1>
        <p className="text-sm text-ink-muted">
          Salud de la capa de ingesta, última actualización, errores activos y umbrales del free
          tier de Vercel Hobby y Upstash Redis.
        </p>
      </div>
      <EstadoInternoPanel />
    </section>
  );
}
