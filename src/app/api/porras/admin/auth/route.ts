import { NextResponse } from "next/server";
import { z } from "zod";
import { logWarn } from "@/lib/observability/logger";
import {
  authenticateAdminLogin,
  buildAdminSessionCookie,
  buildClearAdminCookie,
  extractClientIp,
  verifyAdminRequest,
} from "@/lib/porras/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const loginBodySchema = z.object({
  codigo: z.string().min(1, "Introduce el código de administrador.").max(256),
});

export async function GET(request: Request) {
  const session = await verifyAdminRequest(request);
  if (!session) {
    return NextResponse.json(
      { authenticated: false },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.json(
    {
      authenticated: true,
      expiresAt: new Date(session.exp * 1_000).toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Cuerpo JSON no válido." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = loginBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Introduce un código de administrador válido." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const clientIp = extractClientIp(request);

  try {
    const result = await authenticateAdminLogin(parsed.data.codigo, clientIp);
    if (!result.ok) {
      if (result.status === 429) {
        logWarn("porras.admin.login_rate_limited");
      } else if (result.status === 401) {
        logWarn("porras.admin.login_failed");
      }
      const headers: Record<string, string> = { "Cache-Control": "no-store" };
      if (result.retryAfterSeconds) {
        headers["Retry-After"] = String(result.retryAfterSeconds);
      }
      return NextResponse.json({ error: result.error }, { status: result.status, headers });
    }

    const response = NextResponse.json(
      {
        authenticated: true,
        expiresAt: new Date(result.session.exp * 1_000).toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(buildAdminSessionCookie(result.token));
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logWarn("porras.admin.login_error", { error: message });
    return NextResponse.json(
      { error: "No se pudo verificar el acceso en este momento." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json(
    { authenticated: false },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(buildClearAdminCookie());
  return response;
}
