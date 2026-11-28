import { NextResponse } from "next/server";
import { logWarn } from "@/lib/observability/logger";
import { requireAdmin } from "@/lib/porras/admin-auth";
import { finalizarPorraAdmin } from "@/lib/porras/clasificacion-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

const MENSAJES = {
  no_encontrada: "Porra no encontrada.",
  ya_finalizada: "La porra ya estaba finalizada.",
  sin_datos: "Aún no hay datos de escrutinio: no se puede finalizar.",
} as const;

/** POST: congela el resultado y la clasificación de ahora y cierra la porra (PR-12). */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const result = await finalizarPorraAdmin(id);
    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error,
          mensaje: MENSAJES[result.error],
          ...("final" in result ? { final: result.final } : {}),
        },
        { status: result.status, headers: HEADERS },
      );
    }
    return NextResponse.json({ final: result.final }, { status: 201, headers: HEADERS });
  } catch (err) {
    logWarn("porras.admin.finalizar_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: "error", mensaje: "No se pudo finalizar la porra." },
      { status: 503, headers: HEADERS },
    );
  }
}
