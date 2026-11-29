import type { Metadata } from "next";
import { ClasificacionPublicaPorra } from "@/features/porra/clasificacion-publica";

export const metadata: Metadata = {
  title: "Clasificación de la porra · Elecciones Generales 29N",
  description: "Clasificación en directo de la porra con el escrutinio de las generales del 29N.",
  robots: { index: false, follow: false },
};

interface ClasificacionPageProps {
  params: Promise<{ id: string }>;
}

export default async function ClasificacionPorraPage({ params }: ClasificacionPageProps) {
  const { id } = await params;
  return <ClasificacionPublicaPorra porraId={id} />;
}
