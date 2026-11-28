import { Suspense } from "react";
import type { Metadata } from "next";
import { Cargando } from "@/components/ui";
import { PactometroClient } from "@/features/pactometro";

export const metadata: Metadata = {
  title: "Pactómetro · Elecciones Generales 29N 2026",
  description:
    "Simulador interactivo de mayorías de investidura en el Congreso (350 escaños, mayoría absoluta 176) con escaños en directo o resultado oficial de 2023.",
};

export default function PactometroRoutePage() {
  return (
    <Suspense fallback={<Cargando etiqueta="Cargando pactómetro…" alto="h-96" />}>
      <PactometroClient />
    </Suspense>
  );
}
