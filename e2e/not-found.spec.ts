import { expect, test } from "@playwright/test";

test.describe("404", () => {
  test("una ruta inexistente responde 404 con la página propia", async ({ page }) => {
    const response = await page.goto("/esta-ruta-no-existe");
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: "Esta página no existe", level: 1 }),
    ).toBeVisible();
    // La cabecera del sitio sigue ahí, así que se puede navegar desde la 404.
    await expect(page.getByRole("navigation", { name: "Navegación principal" })).toBeVisible();
  });

  test("lleva a la portada", async ({ page }) => {
    await page.goto("/esta-ruta-no-existe");
    await page
      .getByRole("main")
      .getByRole("link", { name: /^Ir a / })
      .click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("no desplaza en horizontal a 390 px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/esta-ruta-no-existe");
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(390);
  });
});
