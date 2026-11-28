import { NextResponse } from "next/server";
import { logWarn } from "@/lib/observability/logger";
import { requireAdmin } from "@/lib/porras/admin-auth";
import { getClasificacionPorraAdmin } from "@/lib/porras/clasificacion-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Solo el navegador del admin la guarda, unos segundos (el panel pregunta en bucle). */
const HEADERS = {
  "Cache-Control": "private, max-age=5",
  "X-Content-Type-Options": "nosniff",
};

/** GET: clasificación en directo de la porra, o la foto final si está finalizada (PR-11). */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const clasificacion = await getClasificacionPorraAdmin(id);
    if (!clasificacion) {
      return NextResponse.json(
        { error: "Porra no encontrada." },
        { status: 404, headers: { ...HEADERS, "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(clasificacion, { status: 200, headers: HEADERS });
  } catch (err) {
    logWarn("porras.admin.clasificacion_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: "No se pudo calcular la clasificación." },
      { status: 503, headers: { ...HEADERS, "Cache-Control": "no-store" } },
    );
  }
}
