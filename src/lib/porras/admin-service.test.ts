import { describe, expect, it } from "vitest";
import {
  createPorraAdmin,
  deletePorraAdmin,
  getPorraDetalleAdmin,
  listPorrasAdmin,
  updatePorraAdmin,
} from "@/lib/porras/admin-service";
import { getPublicPorra, submitPublicParticipacion } from "@/lib/porras/public-service";
import { MemoryPorrasKv } from "@/lib/porras/redis";
import { CLAVES_PORRAS } from "@/lib/porras/types";

describe("porras admin CRUD service (PR-03)", () => {
  it("crea, lista (más recientes primero con contador), edita y borra en cascada", async () => {
    let now = Date.parse("2026-11-28T12:00:00.000Z");
    const kv = new MemoryPorrasKv(() => now);
    const deps = { kv, nowMs: () => now };

    const created1 = await createPorraAdmin(
      { nombre: "Porra de la oficina", tipo: "espana" },
      deps,
    );
    expect(created1.ok).toBe(true);
    if (!created1.ok) return;
    expect(created1.resumen.participantes).toBe(0);
    expect(created1.resumen.abierta).toBe(true);

    now += 60_000;
    const created2 = await createPorraAdmin({ nombre: "Porra del grup", tipo: "catalunya" }, deps);
    expect(created2.ok).toBe(true);
    if (!created2.ok) return;

    // Listado ordenado por creación descendente
    const lista = await listPorrasAdmin(deps);
    expect(lista.map((p) => p.nombre)).toEqual(["Porra del grup", "Porra de la oficina"]);
    expect(lista.map((p) => p.participantes)).toEqual([0, 0]);

    // Sin participaciones se puede cambiar el tipo y el nombre
    const editedBeforeVotes = await updatePorraAdmin(
      created2.porra.id,
      { nombre: "Porra Catalunya 29N", tipo: "espana", cerradaManualmente: true },
      deps,
    );
    expect(editedBeforeVotes.ok).toBe(true);
    if (editedBeforeVotes.ok) {
      expect(editedBeforeVotes.porra.nombre).toBe("Porra Catalunya 29N");
      expect(editedBeforeVotes.porra.tipo).toBe("espana");
      expect(editedBeforeVotes.resumen.abierta).toBe(false);
    }

    // Flujo integrado con API pública (PR-04): votar en created1
    const pub = await getPublicPorra(created1.porra.id, "203.0.113.1", deps);
    expect(pub.ok).toBe(true);
    const vote = await submitPublicParticipacion(
      created1.porra.id,
      JSON.stringify({
        nombre: "Marta",
        nota: "Remontada final.",
        escanos: { pp: 141, psoe: 112, vox: 38, fa: 21, regionalistas: 38 },
      }),
      "203.0.113.1",
      deps,
    );
    expect(vote.status).toBe(201);

    // El contador en el listado y el detalle de admin reflejan la participación
    const listaConVoto = await listPorrasAdmin(deps);
    const oficina = listaConVoto.find((p) => p.id === created1.porra.id);
    expect(oficina?.participantes).toBe(1);

    const detalle = await getPorraDetalleAdmin(created1.porra.id, deps);
    expect(detalle?.participantes).toBe(1);
    expect(detalle?.participaciones[0]?.nombre).toBe("Marta");
    expect(detalle?.participaciones[0]?.nota).toBe("Remontada final.");

    // Con participaciones, cambiar el tipo debe devolver 409 Conflict
    const blockedTypeChange = await updatePorraAdmin(
      created1.porra.id,
      { tipo: "catalunya" },
      deps,
    );
    expect(blockedTypeChange.ok).toBe(false);
    if (!blockedTypeChange.ok) {
      expect(blockedTypeChange.status).toBe(409);
      expect(blockedTypeChange.error).toContain("No se puede cambiar el tipo");
    }

    // Pero editar el nombre manteniendo el mismo tipo sí funciona
    const renamed = await updatePorraAdmin(
      created1.porra.id,
      { nombre: "Porra Oficina 29N", tipo: "espana" },
      deps,
    );
    expect(renamed.ok).toBe(true);

    // Borrar elimina la porra, sus participaciones y su entrada del índice
    const deleted = await deletePorraAdmin(created1.porra.id, deps);
    expect(deleted.ok).toBe(true);
    expect(await kv.get(CLAVES_PORRAS.porra(created1.porra.id))).toBeNull();
    expect(await kv.hlen(CLAVES_PORRAS.participaciones(created1.porra.id))).toBe(0);
    expect(await getPorraDetalleAdmin(created1.porra.id, deps)).toBeNull();
  });

  it("valida errores de entrada (400) y porras inexistentes (404)", async () => {
    const kv = new MemoryPorrasKv();
    const badCreate = await createPorraAdmin({ nombre: "A", tipo: "espana" }, { kv });
    expect(badCreate.ok).toBe(false);
    if (!badCreate.ok) expect(badCreate.status).toBe(400);

    const notFoundDel = await deletePorraAdmin("no-es-uuid", { kv });
    expect(notFoundDel.ok).toBe(false);
    if (!notFoundDel.ok) expect(notFoundDel.status).toBe(404);
  });
});
