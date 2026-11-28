import { NextResponse, type NextRequest } from "next/server";
import { getEstadoEnDirecto, isSimulationEnabled } from "@/lib/sources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseSimProgress(request: NextRequest): number | undefined {
  if (!isSimulationEnabled()) return undefined;
  const raw = request.nextUrl.searchParams.get("simProgress");
  if (raw === null) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

export async function GET(request: NextRequest) {
  const progressPct = parseSimProgress(request);
  const estado = await getEstadoEnDirecto({
    simulation: progressPct !== undefined ? { progressPct } : undefined,
  });

  const cacheControl =
    estado.modo === "simulacion" || estado.stale
      ? "no-store"
      : "public, s-maxage=30, stale-while-revalidate=60";

  return NextResponse.json(estado, {
    headers: {
      "Cache-Control": cacheControl,
    },
  });
}
