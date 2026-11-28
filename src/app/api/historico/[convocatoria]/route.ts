import { NextResponse } from "next/server";
import { getConvocatoriaConAnterior } from "@/lib/historico/loader";

const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ convocatoria: string }> },
) {
  const { convocatoria } = await context.params;
  const data = getConvocatoriaConAnterior(convocatoria);

  if (!data) {
    return NextResponse.json(
      { error: "Convocatoria histórica no encontrada." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(data, { status: 200, headers: CACHE_HEADERS });
}
