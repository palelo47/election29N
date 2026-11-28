import { expect, test } from "@playwright/test";

const SECTIONS = [
  { path: "/", heading: "Pactómetro" },
  { path: "/pactometro", heading: "Pactómetro" },
  { path: "/historico", heading: "Históricos" },
  { path: "/mapa", heading: "Mapa" },
] as const;

test.describe("Smoke navigation", () => {
  for (const section of SECTIONS) {
    test(`opens ${section.path} (${section.heading})`, async ({ page }) => {
      const response = await page.goto(section.path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: section.heading, level: 1 })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Navegación principal" })).toBeVisible();
    });
  }

  test("navigates across sections using the top bar", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Navegación principal" });

    await nav.getByRole("link", { name: "Pactómetro" }).click();
    await expect(page).toHaveURL(/\/pactometro$/);
    await expect(page.getByRole("heading", { name: "Pactómetro", level: 1 })).toBeVisible();

    await nav.getByRole("link", { name: "Históricos" }).click();
    await expect(page).toHaveURL(/\/historico$/);
    await expect(page.getByRole("heading", { name: "Históricos", level: 1 })).toBeVisible();

    await nav.getByRole("link", { name: "Mapa" }).click();
    await expect(page).toHaveURL(/\/mapa$/);
    await expect(page.getByRole("heading", { name: "Mapa", level: 1 })).toBeVisible();

    await nav.getByRole("link", { name: "Resultados" }).click();
    await expect(page).toHaveURL(/\/$/);

    // Las porras no están en la navegación: se entra por /porras/<uuid> (y el admin por /porras/admin).
    await expect(nav.getByRole("link", { name: /Porra/ })).toHaveCount(0);
  });

  test("/historico cambia entre convocatorias, actualiza ?eleccion= y cabe en 390 px sin scroll horizontal", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/historico");

    await expect(page.getByRole("heading", { name: "Históricos", level: 1 })).toBeVisible();
    await expect(page.getByText("La convocatoria en cifras")).toBeVisible();
    await expect(page.getByText("PP 137 escaños")).toBeVisible();
    await expect(page.getByRole("img", { name: /Hemiciclo de 350 escaños/ })).toBeVisible();

    // Conmutar entre «Como en 2023» y «Agrupado como hoy»
    await page.getByRole("button", { name: "Agrupado como hoy" }).click();
    await expect(page.getByText(/Suma los escaños de 2023/)).toBeVisible();

    // Alternar con la vista en tabla accesible
    await page.getByRole("button", { name: "Ver tabla" }).click();
    await expect(page.getByRole("table")).toBeVisible();
    await page.getByRole("button", { name: "Ver hemiciclo" }).click();
    await expect(page.getByRole("img", { name: /Hemiciclo de 350 escaños/ })).toBeVisible();

    const selector = page.getByRole("radiogroup", { name: "Convocatoria" });
    await selector.getByRole("radio", { name: /10N\s*2019/ }).click();
    await expect(page).toHaveURL(/\/historico\?eleccion=11-19$/);
    await expect(page.getByText("PSOE 120 escaños")).toBeVisible();
    await expect(page.getByText("Reconstrucción con votos municipales")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
