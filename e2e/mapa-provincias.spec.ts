import { expect, test } from "@playwright/test";
import { loadDashboardResumenFixture } from "../src/lib/sources/dashboard-fixtures";

test.describe("Mapa de España por provincias (DS-05)", () => {
  test("renderiza el mapa SVG, leyenda, atribución y tabla accesible a 390 px en ambos temas", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const resumen35 = loadDashboardResumenFixture("resumen35");

    await page.route("**/api/live/estado*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          abierto: true,
          fase: 2,
          version: 350,
          pollMs: 60000,
          actualizadoEn: resumen35.nacional.actualizadoEn,
          modo: "simulacion",
          porcEscrutado: 35,
          stale: false,
        }),
      }),
    );

    await page.route("**/api/live/resumen*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(resumen35),
      }),
    );

    // Tema claro
    await page.addInitScript(() => {
      localStorage.setItem("tema", "light");
    });

    await page.goto("/");

    const mapaImg = page.getByRole("img", { name: /Mapa de España por provincias/i });
    await expect(mapaImg).toBeVisible();
    await expect(mapaImg.locator("svg")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Fuente: Ministerio del Interior/i)).toBeVisible();
    await expect(page.getByText("< 30 %")).toBeVisible();
    await expect(page.getByText("Sin datos")).toBeVisible();

    const overflowLight = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflowLight).toBe(false);

    // Cambiar a vista tabla accesible y comprobar las 52 filas y Canarias sin datos
    await page.getByRole("button", { name: "Ver tabla" }).click();
    const tabla = page.getByRole("table");
    await expect(tabla).toBeVisible();
    await expect(tabla.locator("tbody tr")).toHaveCount(52);
    await expect(tabla.getByText("MADRID")).toBeVisible();
    await expect(tabla.getByText("LAS PALMAS")).toBeVisible();

    // Volver al mapa y probar tema oscuro sin scroll horizontal
    await page.getByRole("button", { name: "Ver mapa" }).click();
    await expect(mapaImg.locator("svg")).toBeVisible({ timeout: 10000 });

    await page.getByRole("button", { name: /tema/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    const overflowDark = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflowDark).toBe(false);
  });
});
