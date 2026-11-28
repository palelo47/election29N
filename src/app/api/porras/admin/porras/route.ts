import { NextResponse } from "next/server";
import { logWarn } from "@/lib/observability/logger";
import { requireAdmin } from "@/lib/porras/admin-auth";
import { createPorraAdmin, listPorrasAdmin } from "@/lib/porras/admin-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const porras = await listPorrasAdmin();
    return NextResponse.json({ porras }, { status: 200, headers: HEADERS });
  } catch (err) {
    logWarn("porras.admin.list_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: "No se pudo cargar el listado de porras." },
      { status: 503, headers: HEADERS },
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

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
    const result = await createPorraAdmin(body);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, ...(result.campos ? { campos: result.campos } : {}) },
        { status: result.status, headers: HEADERS },
      );
    }
    return NextResponse.json(
      { porra: result.porra, resumen: result.resumen },
      { status: 201, headers: HEADERS },
    );
  } catch (err) {
    logWarn("porras.admin.create_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: "No se pudo crear la porra." },
      { status: 503, headers: HEADERS },
    );
  }
}
