import { NextResponse } from "next/server";
import { buildEstadoInterno } from "@/lib/observability";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const estado = await buildEstadoInterno();
  return NextResponse.json(estado, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
