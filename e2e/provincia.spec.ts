import { expect, test, type Page } from "@playwright/test";
import {
  loadDashboardProvinciaFixture,
  loadDashboardResumenFixture,
} from "../src/lib/sources/dashboard-fixtures";

const resumen = loadDashboardResumenFixture("resumen50");
const madrid = loadDashboardProvinciaFixture("provinciaMadrid50");
const canarias = loadDashboardProvinciaFixture("provinciaCanariasSinDatos35");

async function servir(page: Page) {
  await page.route("**/api/live/estado*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        abierto: true,
        fase: 2,
        version: 1,
        pollMs: 60_000,
        actualizadoEn: resumen.nacional.actualizadoEn,
        modo: "simulacion",
        porcEscrutado: resumen.nacional.porcEscrutado,
        stale: false,
      }),
    }),
  );
  await page.route("**/api/live/resumen*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(resumen) }),
  );
  await page.route("**/api/live/ambito/**", (route) => {
    const id = new URL(route.request().url()).pathname.split("/").pop();
    const cuerpo = id === canarias.ambito.id ? canarias : madrid;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(cuerpo),
    });
  });
}

test.describe("Detalle de provincia (DS-06)", () => {
  test("se abre desde la tabla con teclado, se comparte por URL y se cierra con Esc y con atrás", async ({
    page,
  }) => {
    await servir(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Ver tabla" }).click();
    const fila = page
      .getByRole("table")
      .getByRole("row")
      .filter({ hasText: /MADRID/i })
      .first();
    await fila.focus();
    await page.keyboard.press("Enter");

    const dialogo = page.getByRole("dialog", { name: /Madrid/i });
    await expect(dialogo).toBeVisible();
    await expect(page).toHaveURL(/\?provincia=28/);
    await expect(dialogo.getByText(/escaños en juego/)).toBeVisible();
    await expect(dialogo.getByRole("table")).toBeVisible();
    await expect(dialogo.getByText("vs. 2023").first()).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialogo).toBeHidden();
    await expect(page).not.toHaveURL(/provincia=/);

    // Enlace compartido: entra directamente con el detalle abierto; «atrás» no sale de la app.
    await page.goto("/?provincia=28");
    await expect(page.getByRole("dialog", { name: /Madrid/i })).toBeVisible();
    await page.getByRole("button", { name: "Cerrar" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page).not.toHaveURL(/provincia=/);
  });

  test("en móvil es una hoja inferior, sin scroll horizontal; Canarias sin datos lo explica; atrás cierra", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await servir(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Ver tabla" }).click();
    await page
      .getByRole("table")
      .getByRole("row")
      .filter({ hasText: /MADRID/i })
      .first()
      .click();

    const dialogo = page.getByRole("dialog", { name: /Madrid/i });
    await expect(dialogo).toBeVisible();
    const caja = await dialogo.boundingBox();
    expect(Math.round(caja!.y + caja!.height)).toBeGreaterThanOrEqual(843); // pegada abajo
    expect(Math.round(caja!.width)).toBe(390);
    const desborda = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(desborda).toBe(false);

    await page.goBack();
    await expect(page.getByRole("dialog")).toBeHidden();

    const codigoCanarias = canarias.ambito.codigo;
    await page.goto(`/?provincia=${codigoCanarias}`);
    const dlgCanarias = page.getByRole("dialog");
    await expect(dlgCanarias.getByText("Aún no hay votos escrutados")).toBeVisible();
    await expect(dlgCanarias.getByText(/Canarias/)).toBeVisible();
  });
});
