import { expect, test } from "@playwright/test";
import {
  FIXTURE_PORRA_CATALUNYA,
  FIXTURE_PORRA_CERRADA,
  FIXTURE_PORRA_CON_PREGUNTAS,
  FIXTURE_PORRA_ESPANA,
} from "../src/features/porra/fixtures";

test.use({ viewport: { width: 390, height: 844 } });

test.describe("Formulario público de porra (/porras/[id]) en móvil 390 px", () => {
  test("España (350) en tema oscuro: valida reparto, evita doble envío, oculta privacidad y redirige a /", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("tema", "dark");
    });

    const id = FIXTURE_PORRA_ESPANA.id;
    let postCount = 0;
    let postedBody: Record<string, unknown> | null = null;

    await page.route(`**/api/porras/${id}`, async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(FIXTURE_PORRA_ESPANA),
        });
        return;
      }

      postCount += 1;
      postedBody = route.request().postDataJSON() as Record<string, unknown>;
      await new Promise((r) => setTimeout(r, 150));
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.goto(`/porras/${id}`);

    await expect(
      page.getByRole("heading", { name: "Porra de la oficina", level: 1 }),
    ).toBeVisible();
    await expect(page.getByText("Porra · España")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    // Privacidad: sin contador de participantes ni enlaces a admin
    await expect(page.locator('a[href*="/porras/admin"]')).toHaveCount(0);
    await expect(page.getByText(/\d+\s+participantes/i)).toHaveCount(0);

    // Sin desplazamiento horizontal a 390 px
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    const submitBtn = page.getByRole("button", { name: "Enviar participación" });
    await expect(submitBtn).toBeDisabled();

    await page.getByLabel(/Tu nombre/i).fill("Marta");
    await page.getByLabel(/Nota/i).fill("A ver quién acierta");

    await page.locator("#escanos-pp").fill("141");
    await page.locator("#escanos-psoe").fill("112");
    await page.locator("#escanos-vox").fill("38");
    await page.locator("#escanos-fa").fill("21");
    await expect(page.getByText("Faltan 38")).toBeVisible();
    await expect(submitBtn).toBeDisabled();

    // Exceso muestra aviso en critical
    await page.locator("#escanos-regionalistas").fill("42");
    await expect(page.getByText("Te pasas por 4")).toBeVisible();
    await expect(submitBtn).toBeDisabled();

    // Reparto exacto activa envío
    await page.locator("#escanos-regionalistas").fill("38");
    await expect(page.getByText("Reparto completo")).toBeVisible();
    await expect(submitBtn).toBeEnabled();

    // Doble clic rápido: dos clics en el mismo tick, antes de que React desactive el botón.
    await submitBtn.evaluate((btn: HTMLButtonElement) => {
      btn.click();
      btn.click();
    });
    // Un clic más mientras envía o redirige: el botón sigue bloqueado y no debe llegar.
    await submitBtn.click({ timeout: 500 }).catch(() => {});

    await expect(page).toHaveURL(/\/$/);
    expect(postCount).toBe(1);
    expect(postedBody).toEqual({
      nombre: "Marta",
      nota: "A ver quién acierta",
      escanos: { pp: 141, psoe: 112, vox: 38, fa: 21, regionalistas: 38 },
    });
  });

  test("Catalunya (48) en tema claro: controles táctiles +/-, sin overflow y redirección a /", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("tema", "light");
    });

    const id = FIXTURE_PORRA_CATALUNYA.id;
    let postedBody: Record<string, unknown> | null = null;

    await page.route(`**/api/porras/${id}`, async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(FIXTURE_PORRA_CATALUNYA),
        });
        return;
      }
      postedBody = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.goto(`/porras/${id}`);
    await expect(page.getByRole("heading", { name: "Porra del grup", level: 1 })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    await page.getByLabel(/Tu nombre/i).fill("Jordi");
    await page.locator("#escanos-psc").fill("15");
    await page.getByRole("button", { name: "Añadir un escaño a PSC" }).click();
    await expect(page.locator("#escanos-psc")).toHaveValue("16");

    await page.locator("#escanos-erc").fill("12");
    await page.locator("#escanos-junts").fill("5");
    await page.locator("#escanos-pp").fill("6");
    await page.locator("#escanos-vox").fill("6");
    await page.locator("#escanos-comuns").fill("3");

    await expect(page.getByText("Reparto completo")).toBeVisible();
    await page.getByRole("button", { name: "Enviar participación" }).click();

    await expect(page).toHaveURL(/\/$/);
    expect(postedBody).toEqual({
      nombre: "Jordi",
      nota: "",
      escanos: { psc: 16, erc: 12, junts: 5, pp: 6, vox: 6, comuns: 3, otros: 0 },
    });
  });

  test("maneja 404, porra cerrada, errores de validación y rate limit sin perder datos", async ({
    page,
  }) => {
    // 1. 404
    await page.route("**/api/porras/no-existe", (route) =>
      route.fulfill({
        status: 404,
        contentType: "application/json",
        body: '{"error":"Porra no encontrada."}',
      }),
    );
    await page.goto("/porras/no-existe");
    await expect(page.getByText("Esta porra no existe")).toBeVisible();

    // 2. Cerrada
    const idCerrada = FIXTURE_PORRA_CERRADA.id;
    await page.route(`**/api/porras/${idCerrada}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(FIXTURE_PORRA_CERRADA),
      }),
    );
    await page.goto(`/porras/${idCerrada}`);
    await expect(page.getByText("Esta porra está cerrada")).toBeVisible();

    // 3. Preguntas extra + 400 validación + 429 rate limit conservando lo escrito
    const idPreg = FIXTURE_PORRA_CON_PREGUNTAS.id;
    let attempt = 0;
    await page.route(`**/api/porras/${idPreg}`, async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(FIXTURE_PORRA_CON_PREGUNTAS),
        });
        return;
      }
      attempt += 1;
      if (attempt === 1) {
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({
            error: "invalida",
            campos: { nombre: "Nombre no permitido por el servidor." },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          error: "demasiadas_peticiones",
          mensaje: "Espera unos minutos.",
        }),
      });
    });

    await page.goto(`/porras/${idPreg}`);
    await page.getByLabel(/Tu nombre/i).fill("Laia");
    await page.locator("#escanos-psc").fill("16");
    await page.locator("#escanos-erc").fill("12");
    await page.locator("#escanos-junts").fill("5");
    await page.locator("#escanos-pp").fill("6");
    await page.locator("#escanos-vox").fill("6");
    await page.locator("#escanos-comuns").fill("3");
    await page.getByRole("radio", { name: "Sí" }).click();

    await page.getByRole("button", { name: "Enviar participación" }).click();
    await expect(page.getByText("Nombre no permitido por el servidor.")).toBeVisible();
    await expect(page.getByLabel(/Tu nombre/i)).toHaveValue("Laia");

    await page.getByRole("button", { name: "Enviar participación" }).click();
    await expect(page.getByText("Demasiados intentos seguidos")).toBeVisible();
    await expect(page.getByLabel(/Tu nombre/i)).toHaveValue("Laia");
  });
});
