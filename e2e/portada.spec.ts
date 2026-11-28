import { expect, test, type Page } from "@playwright/test";
import { loadDashboardResumenFixture } from "../src/lib/sources/dashboard-fixtures";

type Escenario = "resumen35" | "resumen100";

async function servirEscenario(page: Page, escenario: Escenario | "antes", stale = false) {
  const resumen = escenario === "antes" ? null : loadDashboardResumenFixture(escenario);
  await page.route("**/api/live/estado*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        abierto: escenario !== "antes",
        fase: 2,
        version: 1,
        pollMs: 60_000,
        actualizadoEn: resumen?.nacional.actualizadoEn ?? "2026-11-29T19:30:00Z",
        modo: escenario === "antes" ? "directo" : "simulacion",
        porcEscrutado: resumen?.nacional.porcEscrutado ?? 0,
        stale,
      }),
    }),
  );
  await page.route("**/api/live/resumen*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ...resumen, stale }),
    }),
  );
}

test.describe("Portada: cabecera de resultados (DS-04)", () => {
  test("a mitad de noche: hemiciclo con escaños por asignar, cifras y tabla, a 390 px en ambos temas", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await servirEscenario(page, "resumen35");
    const resumen = loadDashboardResumenFixture("resumen35");

    for (const tema of ["light", "dark"] as const) {
      await page.addInitScript((t) => localStorage.setItem("tema", t), tema);
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "Resultados", level: 1 })).toBeVisible();

      const hemiciclo = page.getByRole("img", { name: /Hemiciclo de 350 escaños/ });
      await expect(hemiciclo).toBeVisible();
      await expect(hemiciclo.locator("svg")).toBeVisible({ timeout: 10_000 });
      const asignados = Object.values(resumen.cabecera.escanos).reduce((s, n) => s + n, 0);
      if (asignados < 350) await expect(hemiciclo).toHaveAttribute("aria-label", /por asignar/);

      await expect(
        page.getByText(`${resumen.cabecera.circunscripcionesConDatos} de 52`),
      ).toBeVisible();
      await expect(page.getByText("Escrutado", { exact: true })).toBeVisible();
      await expect(page.getByText("Participación", { exact: true })).toBeVisible();

      const desborda = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(desborda).toBe(false);
    }

    await page.getByRole("button", { name: "Ver escaños en tabla" }).click();
    const tabla = page.getByRole("table", { name: /Escaños por partido/ });
    await expect(tabla).toBeVisible();
    await expect(tabla.getByText("Por asignar")).toBeVisible();
    await page.getByRole("button", { name: "Ver hemiciclo" }).click();
    await expect(page.getByRole("img", { name: /Hemiciclo de 350 escaños/ })).toBeVisible();
  });

  test("al final: 350 escaños asignados en orden ideológico (PSOE a la izquierda de PP)", async ({
    page,
  }) => {
    await servirEscenario(page, "resumen100");
    await page.goto("/");
    const hemiciclo = page.getByRole("img", { name: /Hemiciclo de 350 escaños/ });
    await expect(hemiciclo).toBeVisible();
    const etiqueta = (await hemiciclo.getAttribute("aria-label")) ?? "";
    expect(etiqueta).not.toMatch(/por asignar/);
    expect(etiqueta.indexOf("PSOE")).toBeLessThan(etiqueta.indexOf("PP"));
    await expect(page.getByText("350 de 350 asignados")).toBeVisible();
  });

  test("antes de las 21:00 muestra el estado vacío, y avisa si el dato está desactualizado", async ({
    page,
  }) => {
    await servirEscenario(page, "antes");
    await page.goto("/");
    await expect(page.getByText("Aún no hay resultados")).toBeVisible();

    const otra = await page.context().newPage();
    await servirEscenario(otra, "resumen35", true);
    await otra.goto("/");
    await expect(otra.getByText(/Sin actualizar desde/)).toBeVisible();
  });
});
