import { NextResponse } from "next/server";
import { logWarn } from "@/lib/observability/logger";
import { requireAdmin } from "@/lib/porras/admin-auth";
import {
  deletePorraAdmin,
  getPorraDetalleAdmin,
  updatePorraAdmin,
} from "@/lib/porras/admin-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const detalle = await getPorraDetalleAdmin(id);
    if (!detalle) {
      return NextResponse.json(
        { error: "Porra no encontrada." },
        { status: 404, headers: HEADERS },
      );
    }
    return NextResponse.json(detalle, { status: 200, headers: HEADERS });
  } catch (err) {
    logWarn("porras.admin.detail_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: "No se pudo cargar la porra." },
      { status: 503, headers: HEADERS },
    );
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Cuerpo JSON no válido." },
      { status: 400, headers: HEADERS },
    );
  }

  try {
    const result = await updatePorraAdmin(id, body);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, ...(result.campos ? { campos: result.campos } : {}) },
        { status: result.status, headers: HEADERS },
      );
    }
    return NextResponse.json(
      { porra: result.porra, resumen: result.resumen },
      { status: 200, headers: HEADERS },
    );
  } catch (err) {
    logWarn("porras.admin.update_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: "No se pudo actualizar la porra." },
      { status: 503, headers: HEADERS },
    );
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const result = await deletePorraAdmin(id);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: HEADERS },
      );
    }
    return NextResponse.json({ ok: true }, { status: 200, headers: HEADERS });
  } catch (err) {
    logWarn("porras.admin.delete_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: "No se pudo eliminar la porra." },
      { status: 503, headers: HEADERS },
    );
  }
}
