import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireAdmin = vi.fn();
const getClasificacionPorraAdmin = vi.fn();

vi.mock("@/lib/porras/admin-auth", () => ({ requireAdmin: (r: Request) => requireAdmin(r) }));
vi.mock("@/lib/porras/clasificacion-service", () => ({
  getClasificacionPorraAdmin: (id: string) => getClasificacionPorraAdmin(id),
}));

const { GET } = await import("./route");

const ID = "6f1c2f7e-1a2b-4c3d-8e9f-0a1b2c3d4e5f";
const llamar = () =>
  GET(new Request(`http://localhost/api/porras/admin/porras/${ID}/clasificacion`), {
    params: Promise.resolve({ id: ID }),
  });

describe("GET /api/porras/admin/porras/[id]/clasificacion", () => {
  beforeEach(() => {
    requireAdmin.mockReset();
    getClasificacionPorraAdmin.mockReset();
    requireAdmin.mockResolvedValue({ ok: true, session: {} });
  });

  it("401 sin sesión de admin", async () => {
    requireAdmin.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ error: "No autorizado" }, { status: 401 }),
    });
    const res = await llamar();
    expect(res.status).toBe(401);
    expect(getClasificacionPorraAdmin).not.toHaveBeenCalled();
  });

  it("404 si la porra no existe", async () => {
    getClasificacionPorraAdmin.mockResolvedValue(null);
    const res = await llamar();
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("200 con la clasificación y caché privada corta", async () => {
    getClasificacionPorraAdmin.mockResolvedValue({ fuente: "directo", clasificacion: null });
    const res = await llamar();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=5");
    expect(await res.json()).toEqual({ fuente: "directo", clasificacion: null });
    expect(getClasificacionPorraAdmin).toHaveBeenCalledWith(ID);
  });

  it("503 si falla el directo", async () => {
    getClasificacionPorraAdmin.mockRejectedValue(new Error("caída"));
    const res = await llamar();
    expect(res.status).toBe(503);
  });
});
