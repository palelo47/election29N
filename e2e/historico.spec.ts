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

  test("2023 (por defecto) tiene su serie reconstruida y acaba en el resultado oficial", async ({
    page,
  }) => {
    await page.goto("/historico");
    const seccion = page.locator("section", {
      has: page.getByRole("heading", { name: "Escaños según el voto escrutado" }),
    });
    await expect(seccion.getByText("Reconstrucción con votos municipales")).toBeVisible();
    await expect(page.getByText("No hay serie de escrutinio para esta convocatoria")).toHaveCount(
      0,
    );
    await expect(seccion.getByRole("img", { name: /Evolución de escaños/ })).toHaveAttribute(
      "aria-label",
      /PP 137, PSOE 121/,
    );
  });
});

test.describe("Históricos: mapa de resultados por provincia (HI-07)", () => {
  for (const tema of ["light", "dark"] as const) {
    test(`renderiza el mapa provincial, tabla de 52 provincias y detalle de Madrid a 390 px (${tema})`, async ({
      page,
    }) => {
      await page.addInitScript((t) => localStorage.setItem("tema", t), tema);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/historico?eleccion=07-23");

      const seccionMapa = page.locator("section", {
        has: page.getByRole("heading", { name: "Resultados por provincia" }),
      });
      const mapaImg = seccionMapa.getByRole("img", { name: /Mapa de España por provincias/i });
      await expect(mapaImg).toBeVisible();
      await expect(mapaImg.locator("svg")).toBeVisible({ timeout: 10000 });

      // Cambiar a la tabla accesible de las 52 provincias
      await seccionMapa.getByRole("button", { name: "Ver provincias en tabla" }).click();
      const tabla = seccionMapa.getByRole("table");
      await expect(tabla).toBeVisible();
      await expect(tabla.locator("tbody tr")).toHaveCount(52);
      await expect(tabla.getByRole("columnheader", { name: "Participación" })).toBeVisible();

      // Abrir Madrid y comprobar hoja inferior, cifras, comparativa y URL compartible
      await tabla
        .locator("tbody tr")
        .filter({ hasText: /MADRID/i })
        .first()
        .click();
      const dialogo = page.getByRole("dialog", { name: /Madrid/i });
      await expect(dialogo).toBeVisible();
      await expect(page).toHaveURL(/eleccion=07-23.*provincia=28|provincia=28.*eleccion=07-23/);
      await expect(dialogo.getByText("37 escaños en juego")).toBeVisible();
      await expect(dialogo.getByText("vs. 10N 2019").first()).toBeVisible();
      await expect(dialogo.getByRole("table")).toContainText("PP");
      await expect(dialogo.getByRole("table")).toContainText("SUMAR");

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);

      // Cerrar con atrás
      await page.goBack();
      await expect(dialogo).toBeHidden();
      await expect(page).not.toHaveURL(/provincia=/);
    });
  }

  test("actualiza los resultados provinciales al cambiar de convocatoria y abre enlace compartido", async ({
    page,
  }) => {
    await page.goto("/historico?eleccion=11-19&provincia=28");

    const dialogo = page.getByRole("dialog", { name: /Madrid/i });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByText("Generales 10N 2019", { exact: true })).toBeVisible();
    await expect(dialogo.getByText("vs. 28A 2019").first()).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialogo).toBeHidden();
    await expect(page).toHaveURL(/\/historico\?eleccion=11-19$/);

    // Cambiar a 20N 2011 (sin convocatoria anterior) y abrir Barcelona desde la tabla
    const selector = page.getByRole("radiogroup", { name: "Convocatoria" });
    await selector.getByRole("radio", { name: /20N\s*2011/ }).click();
    await expect(page).toHaveURL(/\/historico\?eleccion=11-11$/);

    const seccionMapa = page.locator("section", {
      has: page.getByRole("heading", { name: "Resultados por provincia" }),
    });
    await seccionMapa.getByRole("button", { name: "Ver provincias en tabla" }).click();
    await seccionMapa
      .getByRole("table")
      .locator("tbody tr")
      .filter({ hasText: /BARCELONA/i })
      .first()
      .click();

    const dlgBcn = page.getByRole("dialog", { name: /Barcelona/i });
    await expect(dlgBcn).toBeVisible();
    await expect(dlgBcn.getByText("Generales 20N 2011", { exact: true })).toBeVisible();
    await expect(dlgBcn.getByRole("table")).toContainText("CiU");
  });
});
