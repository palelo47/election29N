import { NextResponse } from "next/server";
import { logWarn } from "@/lib/observability/logger";
import { extractClientIp } from "@/lib/porras/admin-auth";
import { getPublicPorra, submitPublicParticipacion } from "@/lib/porras/public-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SECURITY_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const ip = extractClientIp(request);

  try {
    const result = await getPublicPorra(id, ip);
    if (!result.ok) {
      const headers = { ...SECURITY_HEADERS };
      if (result.retryAfterSeconds) {
        headers["Retry-After"] = String(result.retryAfterSeconds);
      }
      return NextResponse.json({ error: result.error }, { status: result.status, headers });
    }
    return NextResponse.json(result.data, { status: 200, headers: SECURITY_HEADERS });
  } catch (err) {
    logWarn("porras.public.get_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: "Servicio temporalmente no disponible." },
      { status: 503, headers: SECURITY_HEADERS },
    );
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const ip = extractClientIp(request);

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return NextResponse.json(
      { error: "invalida", mensaje: "No se pudo leer el cuerpo de la solicitud." },
      { status: 400, headers: SECURITY_HEADERS },
    );
  }

  try {
    const result = await submitPublicParticipacion(id, rawText, ip);
    if (!result.ok) {
      if (result.status === 429) {
        logWarn("porras.public.post_rate_limited");
      }
      const headers = { ...SECURITY_HEADERS };
      if (result.retryAfterSeconds) {
        headers["Retry-After"] = String(result.retryAfterSeconds);
      }
      return NextResponse.json(
        {
          error: result.code,
          mensaje: result.error,
          ...(result.campos ? { campos: result.campos } : {}),
        },
        { status: result.status, headers },
      );
    }
    // Respuesta mínima: nunca expone contadores, lista de participantes ni IDs internos
    return NextResponse.json({ ok: true }, { status: 201, headers: SECURITY_HEADERS });
  } catch (err) {
    logWarn("porras.public.post_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: "No se pudo guardar la participación en este momento." },
      { status: 503, headers: SECURITY_HEADERS },
    );
  }
}
