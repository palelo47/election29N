import { expect, test, type Page } from "@playwright/test";

/**
 * Recorrido completo (G-02): la app de verdad, sin simular respuestas, con los datos de
 * `npm run dev:mock` (simulación de 2023 y porras de ejemplo; ver playwright.config.ts).
 *
 * 1. Ninguna página pública ni del admin lanza errores de JavaScript, tiene título y cabe a 390 px.
 * 2. Una noche de punta a punta: portada → detalle de provincia → pactómetro → históricos → mapa
 *    → porra → admin, en escritorio con tema claro y en móvil con tema oscuro.
 */

const PORRA_ESPANA = "/porras/11111111-1111-4111-8111-111111111111";
const CODIGO_ADMIN = process.env.PORRAS_ADMIN_CODE?.trim() || "mock-admin-29n";

const PAGINAS: readonly { ruta: string; titulo: RegExp; estado?: number }[] = [
  { ruta: "/", titulo: /^Resultados$/ },
  { ruta: "/pactometro", titulo: /^Pactómetro$/ },
  { ruta: "/pactometro?si=PSOE,FA&no=PP,VOX&origen=2023", titulo: /^Pactómetro$/ },
  { ruta: "/historico", titulo: /^Históricos$/ },
  { ruta: "/historico?eleccion=11-19", titulo: /^Históricos$/ },
  { ruta: "/mapa", titulo: /^Mapa$/ },
  { ruta: "/estado", titulo: /^Estado interno/ },
  { ruta: "/muestra", titulo: /./ },
  { ruta: "/porras/admin", titulo: /^Administración de porras$/ },
  { ruta: PORRA_ESPANA, titulo: /Porra de la oficina/ },
  { ruta: "/esta-ruta-no-existe", titulo: /^Esta página no existe$/, estado: 404 },
];

const VARIANTES = [
  { nombre: "escritorio claro", viewport: { width: 1280, height: 900 }, tema: "light" },
  { nombre: "móvil oscuro", viewport: { width: 390, height: 844 }, tema: "dark" },
] as const;

/** Errores de JavaScript y de consola de la página (salvo el 404 esperado de un recurso). */
function vigilarErrores(page: Page): string[] {
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const texto = m.text();
    if (/Failed to load resource: .* 404/.test(texto)) return;
    errores.push(`console: ${texto}`);
  });
  return errores;
}

async function sinDesbordeHorizontal(page: Page) {
  const { scroll, ancho } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    ancho: window.innerWidth,
  }));
  expect(scroll, "la página no desplaza en horizontal").toBeLessThanOrEqual(ancho);
}

for (const variante of VARIANTES) {
  test.describe(`Recorrido completo · ${variante.nombre}`, () => {
    test.use({ viewport: variante.viewport, colorScheme: variante.tema });

    test("todas las páginas cargan sin errores, con título y sin desbordar", async ({ page }) => {
      test.setTimeout(120_000);
      const errores = vigilarErrores(page);

      for (const { ruta, titulo, estado = 200 } of PAGINAS) {
        await test.step(ruta, async () => {
          const respuesta = await page.goto(ruta);
          expect(respuesta?.status(), `estado HTTP de ${ruta}`).toBe(estado);
          await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
          await expect(page.locator("html")).toHaveAttribute("data-theme", variante.tema);
          // Deja tiempo a los gráficos (ECharts y el mapa se cargan en diferido).
          await page.waitForLoadState("networkidle").catch(() => {});
          await sinDesbordeHorizontal(page);
          expect(errores, `errores en ${ruta}`).toEqual([]);
        });
      }
    });

    test("una noche de punta a punta", async ({ page }) => {
      test.setTimeout(120_000);
      const errores = vigilarErrores(page);
      const nav = page.getByRole("navigation", { name: "Navegación principal" });

      await test.step("portada: hemiciclo, cifras y detalle de una provincia", async () => {
        await page.goto("/");
        await expect(page.getByRole("img", { name: /Hemiciclo/ })).toBeVisible();
        await expect(page.getByText("Circunscripciones")).toBeVisible();
        await page.getByRole("button", { name: "Ver tabla" }).click();
        await page
          .getByRole("table")
          .getByRole("row")
          .filter({ hasText: /MADRID/i })
          .first()
          .click();
        const dialogo = page.getByRole("dialog", { name: /Madrid/i });
        await expect(dialogo).toBeVisible();
        await expect(page).toHaveURL(/\?provincia=28/);
        await expect(dialogo.getByText(/escaños en juego/)).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(dialogo).toBeHidden();
      });

      await test.step("pactómetro: un pacto rápido da un desenlace y se guarda en la URL", async () => {
        await nav.getByRole("link", { name: "Pactómetro" }).click();
        await expect(page.getByRole("heading", { level: 1, name: "Pactómetro" })).toBeVisible();
        await page
          .getByRole("radiogroup", { name: "Origen de los escaños" })
          .getByRole("radio", { name: "Resultado de 2023" })
          .click();
        await page.getByRole("button", { name: "Bloque de la investidura de 2023" }).click();
        await expect(page.getByRole("status")).toContainText(
          "Mayoría absoluta en primera votación",
        );
        await expect(page).toHaveURL(/si=/);
        await sinDesbordeHorizontal(page);
      });

      await test.step("históricos: cambia de convocatoria y lo refleja en la URL", async () => {
        await nav.getByRole("link", { name: "Históricos" }).click();
        await expect(page.getByRole("heading", { level: 1, name: "Históricos" })).toBeVisible();
        await page
          .getByRole("radiogroup", { name: "Convocatoria" })
          .getByRole("radio", { name: /10N\s*2019/ })
          .click();
        await expect(page).toHaveURL(/eleccion=11-19/);
        await expect(page.getByText("PSOE 120 escaños")).toBeVisible();
        await expect(page.getByText("Reconstrucción con votos municipales")).toBeVisible();
      });

      await test.step("mapa: abre el detalle de provincia, también por enlace /mapa/<código>", async () => {
        await nav.getByRole("link", { name: "Mapa" }).click();
        await expect(page.getByRole("heading", { level: 1, name: "Mapa" })).toBeVisible();
        await page.getByRole("button", { name: "Ver tabla" }).click();
        await page
          .getByRole("table")
          .getByRole("row")
          .filter({ hasText: /TOLEDO/i })
          .first()
          .click();
        await expect(page.getByRole("dialog", { name: /Toledo/i })).toBeVisible();
        await page.getByRole("button", { name: "Cerrar" }).click();
        await expect(page.getByRole("dialog")).toBeHidden();

        await page.goto("/mapa/28");
        await expect(page).toHaveURL(/\/mapa\?provincia=28$/);
        await expect(page.getByRole("dialog", { name: /Madrid/i })).toBeVisible();
      });

      await test.step("porra pública: el formulario carga y bloquea el envío incompleto", async () => {
        await page.goto(PORRA_ESPANA);
        await expect(page.getByLabel("Tu nombre")).toBeVisible();
        await expect(page.getByText(/de 350 escaños/)).toBeVisible();
        await expect(page.getByRole("button", { name: "Enviar participación" })).toBeDisabled();
        await sinDesbordeHorizontal(page);
      });

      await test.step("admin: entra con el código y ve el listado de porras", async () => {
        await page.goto("/porras/admin");
        await page.getByLabel("Código de acceso").fill(CODIGO_ADMIN);
        await page.getByRole("button", { name: "Entrar" }).click();
        await expect(page.getByRole("heading", { level: 1, name: "Porras" })).toBeVisible();
        await expect(page.getByText("Porra de la oficina · España")).toBeVisible();
        await sinDesbordeHorizontal(page);
      });

      expect(errores).toEqual([]);
    });
  });
}
