import { expect, test } from "@playwright/test";

/**
 * HT-07: la app se ve bien en el móvil. Cada ruta, a 390 px y en los dos temas:
 * sin desplazamiento horizontal y con los controles de la cabecera de al menos 44 px.
 */
const RUTAS = [
  "/",
  "/pactometro",
  "/historico",
  "/mapa",
  "/porras/admin",
  "/porras/99999999-9999-4999-8999-999999999999",
  "/estado",
  "/muestra",
  "/esta-ruta-no-existe",
];

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

for (const tema of ["light", "dark"] as const) {
  test.describe(`móvil 390 px · tema ${tema}`, () => {
    test.use({ colorScheme: tema });

    for (const ruta of RUTAS) {
      test(`${ruta} no desplaza en horizontal`, async ({ page }) => {
        await page.goto(ruta);
        await page.waitForLoadState("load");
        await page.waitForTimeout(800);
        const { scrollWidth, ancho } = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          ancho: window.innerWidth,
        }));
        expect(scrollWidth).toBeLessThanOrEqual(ancho);
      });
    }

    test("la cabecera tiene objetivos táctiles de 44 px", async ({ page }) => {
      await page.goto("/");
      const nav = page.getByRole("navigation", { name: "Navegación principal" });
      const controles = [
        page.getByRole("link", { name: "Elecciones 29N" }),
        page.getByRole("button", { name: /Cambiar a tema/ }),
        ...(await nav.getByRole("link").all()),
      ];
      for (const c of controles) {
        const caja = await c.boundingBox();
        expect(caja, (await c.textContent()) ?? "").not.toBeNull();
        expect(caja!.height).toBeGreaterThanOrEqual(44);
      }
      // Las pestañas llenan la fila: ninguna columna vacía.
      const enlaces = await nav.getByRole("link").all();
      const cajaNav = await nav.boundingBox();
      const ultima = await enlaces.at(-1)!.boundingBox();
      expect(cajaNav!.x + cajaNav!.width - (ultima!.x + ultima!.width)).toBeLessThan(2);
    });
  });
}
