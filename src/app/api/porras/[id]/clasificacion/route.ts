import { NextResponse } from "next/server";
import { logWarn } from "@/lib/observability/logger";
import { getClasificacionPorraPublica } from "@/lib/porras/clasificacion-publica";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Pública y la piden todos los participantes a la vez: la CDN de Vercel la sirve unos segundos
 * (`s-maxage`) para no multiplicar lecturas de Redis ni invocaciones. Una porra finalizada ya
 * no cambia y se guarda más.
 */
const CACHE_DIRECTO = "public, max-age=0, s-maxage=15, stale-while-revalidate=30";
const CACHE_FINAL = "public, max-age=0, s-maxage=300, stale-while-revalidate=600";
const NO_STORE = "no-store";

function headers(cache: string): Record<string, string> {
  return { "Cache-Control": cache, "X-Content-Type-Options": "nosniff" };
}

/** GET: clasificación pública (solo con la porra cerrada; sin notas ni ids internos). */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  try {
    const publica = await getClasificacionPorraPublica(id);
    if (!publica) {
      return NextResponse.json(
        { error: "Porra no encontrada." },
        { status: 404, headers: headers(NO_STORE) },
      );
    }
    const final = publica.estado === "visible" && publica.datos.fuente === "final";
    return NextResponse.json(publica, {
      status: 200,
      headers: headers(final ? CACHE_FINAL : CACHE_DIRECTO),
    });
  } catch (err) {
    logWarn("porras.public.clasificacion_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: "No se pudo calcular la clasificación." },
      { status: 503, headers: headers(NO_STORE) },
    );
  }
}
