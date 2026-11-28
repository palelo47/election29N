import { redirect } from "next/navigation";
import { PARAMETRO_PROVINCIA } from "@/features/portada/parametros";

interface MapaPageProps {
  params: Promise<{ ambito?: string[] }>;
}

/**
 * DS-07: la pestaña «Mapa» ya no existe; el mapa de provincias está en la portada.
 * Se conservan los enlaces antiguos: `/mapa` lleva a `/` y `/mapa/<código INE>`
 * (p. ej. `/mapa/28`) abre ese detalle en la portada (`/?provincia=28`).
 */
export default async function MapaPage({ params }: MapaPageProps) {
  const { ambito } = await params;
  const codigo = ambito?.[0];
  redirect(
    codigo && /^\d{1,2}$/.test(codigo)
      ? `/?${PARAMETRO_PROVINCIA}=${codigo.padStart(2, "0")}`
      : "/",
  );
}
