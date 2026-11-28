import { expect, test, type Page } from "@playwright/test";
import { MOCK_PORRAS_SEED, MOCK_PORRA_IDS } from "../src/lib/porras/mock-seed";
import { calcularClasificacion } from "../src/lib/porras/scoring";
import type {
  ClasificacionPorraAdmin,
  FinalPorra,
  PorraResumenAdmin,
} from "../src/lib/porras/types";

/**
 * Scoring de porras en el admin (PR-13/PR-14): entrar, seguir una porra en directo,
 * finalizarla y ver los resultados. La API se simula con page.route (como en
 * porra-public.spec.ts), con las participaciones del seed de dev:mock y el cálculo real.
 */

const SEED = MOCK_PORRAS_SEED.find((s) => s.porra.id === MOCK_PORRA_IDS.espanaAbierta)!;
const ID = SEED.porra.id;
// Resultado de la simulación al 100 % (ver mock-seed.test.ts): PP+VOX = 169.
const REAL = { pp: 136, psoe: 122, vox: 33, fa: 31, regionalistas: 28 };

function resultado(porc: number) {
  return {
    tipo: "espana" as const,
    porOpcion: REAL,
    porcEscrutado: porc,
    hayDatos: true,
    actualizadoEn: "2026-11-29T22:47:12.000Z",
    modo: "simulacion" as const,
    stale: false,
  };
}

async function simularApi(page: Page) {
  let sesion = false;
  let final: FinalPorra | null = null;
  const llamadas = { finalizar: 0 };

  await page.route("**/api/porras/admin/auth", async (route) => {
    if (route.request().method() === "POST") {
      const { codigo } = route.request().postDataJSON() as { codigo: string };
      sesion = codigo === "mock-admin-29n";
      await route.fulfill({
        status: sesion ? 200 : 401,
        json: sesion
          ? { authenticated: true }
          : { authenticated: false, error: "Código incorrecto." },
      });
      return;
    }
    await route.fulfill({ json: { authenticated: sesion } });
  });

  await page.route("**/api/live/estado", (route) =>
    route.fulfill({
      json: {
        abierto: true,
        fase: 3,
        version: 1,
        pollMs: 5_000,
        actualizadoEn: "2026-11-29T22:47:12.000Z",
        modo: "simulacion",
        stale: false,
      },
    }),
  );

  await page.route("**/api/porras/admin/porras", (route) => {
    const resumen: PorraResumenAdmin = {
      id: ID,
      nombre: SEED.porra.nombre,
      tipo: "espana",
      cierre: SEED.porra.cierre,
      abierta: !final,
      finalizada: Boolean(final),
      participantes: SEED.participaciones.length,
      creadaEn: SEED.porra.creadaEn,
    };
    return route.fulfill({ json: { porras: [resumen] } });
  });

  await page.route(`**/api/porras/admin/porras/${ID}/clasificacion`, (route) => {
    const r = final?.resultado ?? resultado(88.4);
    const body: ClasificacionPorraAdmin = {
      porra: { id: ID, nombre: SEED.porra.nombre, tipo: "espana", abierta: !final },
      participantes: SEED.participaciones.length,
      fuente: final ? "final" : "directo",
      finalizadaEn: final?.finalizadaEn ?? null,
      resultado: r,
      clasificacion:
        final?.clasificacion ?? calcularClasificacion("espana", SEED.participaciones, REAL),
      motivoSinDatos: null,
    };
    return route.fulfill({ json: body });
  });

  await page.route(`**/api/porras/admin/porras/${ID}/finalizar`, (route) => {
    llamadas.finalizar += 1;
    final = {
      porraId: ID,
      finalizadaEn: "2026-11-29T23:58:40.000Z",
      resultado: resultado(99.8),
      clasificacion: calcularClasificacion("espana", SEED.participaciones, REAL),
    };
    return route.fulfill({ status: 201, json: { final } });
  });

  return llamadas;
}

for (const { nombre, viewport } of [
  { nombre: "escritorio", viewport: { width: 1280, height: 900 } },
  { nombre: "móvil 390 px", viewport: { width: 390, height: 844 } },
]) {
  test.describe(`Admin de porras: seguir y finalizar (${nombre})`, () => {
    test.use({ viewport });

    test("entra, sigue la clasificación en directo, finaliza y ve los resultados", async ({
      page,
    }) => {
      const llamadas = await simularApi(page);
      await page.goto("/porras/admin");

      await page.getByLabel("Código de acceso").fill("mock-admin-29n");
      await page.getByRole("button", { name: "Entrar" }).click();

      // Listado → Seguir
      await expect(page.getByText(SEED.porra.nombre)).toBeVisible();
      await page.getByRole("button", { name: "Seguir" }).click();

      // Seguir porra
      await expect(page.getByRole("heading", { level: 1, name: SEED.porra.nombre })).toBeVisible();
      await expect(page.getByText("En directo")).toBeVisible();
      await expect(page.getByText("88,4 % escrutado")).toBeVisible();
      const filas = page.getByRole("list", { name: "Clasificación" }).locator(":scope > li");
      await expect(filas).toHaveCount(6);
      // Iker y Sara empatan en todo: comparten puesto.
      const puestoDe = async (n: string) =>
        (await filas.filter({ hasText: n }).locator("summary span").first().textContent())?.trim();
      expect(await puestoDe("Iker")).toBe(await puestoDe("Sara"));
      // Nuria clava el bloque de la derecha.
      await expect(filas.filter({ hasText: "Nuria" })).toContainText("Bloque 0,0 %");

      // Desplegar la primera fila muestra su apuesta.
      await filas.first().locator("summary").click();
      await expect(filas.first()).toContainText("predichos");

      const sinScroll = await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      );
      expect(sinScroll).toBe(true);

      // Finalizar: confirmación en la página, luego resultados finales.
      await page.getByRole("button", { name: "Finalizar porra" }).click();
      await expect(page.getByText("¿Finalizar la porra ahora?")).toBeVisible();
      await expect(page.getByText("No se puede deshacer.")).toBeVisible();
      await page.getByRole("button", { name: "Sí, finalizar" }).click();

      await expect(page.getByText("Clasificación final")).toBeVisible();
      await expect(
        page.getByRole("list", { name: "Podio" }).locator(":scope > li"),
      ).not.toHaveCount(0);
      await expect(page.getByText(/congelado a las/)).toContainText(
        /Resultado con el 99,8\s%\sescrutado/,
      );
      await expect(page.getByRole("button", { name: "Finalizar porra" })).toHaveCount(0);
      expect(llamadas.finalizar).toBe(1);

      // Volver: el listado la marca como finalizada.
      await page.getByRole("button", { name: "← Porras" }).click();
      await expect(page.getByText("Finalizada")).toBeVisible();
      await expect(page.getByRole("button", { name: "Resultados" })).toBeVisible();
    });

    test("cancelar la confirmación no finaliza", async ({ page }) => {
      const llamadas = await simularApi(page);
      await page.goto("/porras/admin");
      await page.getByLabel("Código de acceso").fill("mock-admin-29n");
      await page.getByRole("button", { name: "Entrar" }).click();
      await page.getByRole("button", { name: "Seguir" }).click();
      await page.getByRole("button", { name: "Finalizar porra" }).click();
      await page.getByRole("button", { name: "Cancelar" }).click();
      await expect(page.getByText("¿Finalizar la porra ahora?")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Finalizar porra" })).toBeVisible();
      expect(llamadas.finalizar).toBe(0);
    });
  });
}
