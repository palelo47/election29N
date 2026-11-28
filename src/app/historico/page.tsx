import { Suspense } from "react";
import type { Metadata } from "next";
import { Cargando, EstadoVacio } from "@/components/ui";
import { HistoricoView } from "@/features/historico/historico-view";
import { resolverConvocatoriaInicial } from "@/features/historico/historico-utils";
import {
  getConvocatoriaConAnterior,
  getIndiceHistorico,
  getLinajesHistoricos,
} from "@/lib/historico/loader";

export const metadata: Metadata = {
  title: "Históricos · Elecciones Generales 29N",
  description:
    "Resultados, estadísticas y comparativa de elecciones generales anteriores al Congreso (2011–2023).",
};

interface HistoricoPageProps {
  searchParams: Promise<{ eleccion?: string }>;
}

export default async function HistoricoPage({ searchParams }: HistoricoPageProps) {
  const params = await searchParams;
  const indice = getIndiceHistorico();
  const linajes = getLinajesHistoricos();
  const eleccionInicial = resolverConvocatoriaInicial(params.eleccion, indice.convocatorias);
  const datosIniciales = getConvocatoriaConAnterior(eleccionInicial);

  if (!datosIniciales) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Históricos</h1>
        <EstadoVacio titulo="No se han encontrado datos históricos">
          Comprueba que los ficheros de <code>data/static/historico/</code> estén generados.
        </EstadoVacio>
      </section>
    );
  }

  return (
    <Suspense fallback={<Cargando etiqueta="Cargando históricos…" alto="h-96" />}>
      <HistoricoView
        indice={indice}
        linajes={linajes}
        eleccionInicial={eleccionInicial}
        datosIniciales={datosIniciales}
      />
    </Suspense>
  );
}
