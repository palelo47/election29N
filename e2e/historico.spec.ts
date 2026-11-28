import { expect, test } from "@playwright/test";

test.describe("Históricos: escaños según el voto escrutado (HI-06)", () => {
  for (const tema of ["light", "dark"] as const) {
    test(`10N 2019: líneas, mayoría y tabla accesible a 390 px (${tema})`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("tema", t), tema);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/historico?eleccion=11-19");

      const seccion = page.locator("section", {
        has: page.getByRole("heading", { name: "Escaños según el voto escrutado" }),
      });
      await expect(seccion.getByText("Reconstrucción con votos municipales")).toBeVisible();
      const grafica = seccion.getByRole("img", { name: /Evolución de escaños/ });
      await expect(grafica).toHaveAttribute("aria-label", /PSOE 120, PP 89/);
      await expect(grafica.locator("svg")).toBeVisible();
      await expect(grafica.getByText("Mayoría 176")).toBeVisible();
      await expect(grafica.getByText("PSOE 120")).toBeVisible();
      await expect(
        seccion.getByRole("list", { name: "Escaños al 100 % escrutado" }).getByText("Resto"),
      ).toBeVisible();

      await grafica.screenshot({ path: `test-results/hi06-evolucion-${tema}.png` });

      await seccion.getByRole("button", { name: "Ver evolución en tabla" }).click();
      const tabla = seccion.getByRole("table", { name: /según el porcentaje escrutado/ });
      await expect(tabla).toBeVisible();
      await expect(tabla.getByRole("row")).toHaveCount(21);
      await expect(tabla.getByRole("columnheader", { name: "Por asignar" })).toBeVisible();
      await seccion.getByRole("button", { name: "Ver gráfica de evolución" }).click();
      await expect(grafica).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }

  test("2023 no tiene serie: estado vacío con la nota metodológica", async ({ page }) => {
    await page.goto("/historico?eleccion=07-23");
    await expect(page.getByText("No hay serie de escrutinio para esta convocatoria")).toBeVisible();
    await expect(page.getByRole("img", { name: /Evolución de escaños/ })).toHaveCount(0);
  });
});
