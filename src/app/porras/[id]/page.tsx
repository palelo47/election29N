import type { Metadata } from "next";
import { getPorraFixture } from "@/features/porra/fixtures";
import { PorraPublicForm } from "@/features/porra/porra-public-form";

export const metadata: Metadata = {
  title: "Porra · Elecciones Generales 29N",
  description: "Envía tu predicción de escaños para las elecciones generales del 29N.",
  robots: { index: false, follow: false },
};

interface PorraPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fixture?: string }>;
}

export default async function PorraPublicPage({ params, searchParams }: PorraPageProps) {
  const { id } = await params;
  const { fixture } = await searchParams;
  const permitirFixtures =
    process.env.NODE_ENV !== "production" || process.env.ALLOW_PORRA_FIXTURES === "true";
  const fixtureInicial = permitirFixtures ? getPorraFixture(fixture) : null;

  return <PorraPublicForm porraId={id} fixtureInicial={fixtureInicial} />;
}
