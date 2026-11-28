import { NextResponse, type NextRequest } from "next/server";
import type { Eleccion } from "@/lib/electoral";
import {
  getResumenEnDirecto,
  isSimulationEnabled,
  SourceFetchError,
  SourceValidationError,
} from "@/lib/sources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseEleccion(raw: string | null): Eleccion | null {
  if (!raw || raw === "congreso") return "congreso";
  if (raw === "senado") return "senado";
  return null;
}

function parseSimProgress(request: NextRequest): number | undefined {
  if (!isSimulationEnabled()) return undefined;
  const raw = request.nextUrl.searchParams.get("simProgress");
  if (raw === null) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

export async function GET(request: NextRequest) {
  const eleccion = parseEleccion(request.nextUrl.searchParams.get("e"));
  if (!eleccion) {
    return NextResponse.json(
      { error: "Parámetro 'e' no válido. Usa 'congreso' o 'senado'." },
      { status: 400 },
    );
  }

  const progressPct = parseSimProgress(request);

  try {
    const resumen = await getResumenEnDirecto(eleccion, {
      simulation: progressPct !== undefined ? { progressPct } : undefined,
    });

    const cacheControl =
      resumen.modo === "simulacion" || resumen.stale
        ? "no-store"
        : "public, s-maxage=30, stale-while-revalidate=300";

    return NextResponse.json(resumen, {
      headers: {
        "Cache-Control": cacheControl,
      },
    });
  } catch (err) {
    const status =
      err instanceof SourceValidationError ? 502 : err instanceof SourceFetchError ? 503 : 500;
    const message = err instanceof Error ? err.message : "Error desconocido al leer los datos.";
    return NextResponse.json({ error: message, stale: true }, { status });
  }
}
