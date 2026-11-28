import { expect, test } from "@playwright/test";

const SECTIONS = [
  { path: "/", heading: "Pactómetro" },
  { path: "/historico", heading: "Históricos" },
  { path: "/mapa", heading: "Mapa" },
  { path: "/porra", heading: "Porra" },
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

    await nav.getByRole("link", { name: "Históricos" }).click();
    await expect(page).toHaveURL(/\/historico$/);
    await expect(page.getByRole("heading", { name: "Históricos", level: 1 })).toBeVisible();

    await nav.getByRole("link", { name: "Mapa" }).click();
    await expect(page).toHaveURL(/\/mapa$/);
    await expect(page.getByRole("heading", { name: "Mapa", level: 1 })).toBeVisible();

    await nav.getByRole("link", { name: "Porra" }).click();
    await expect(page).toHaveURL(/\/porra$/);
    await expect(page.getByRole("heading", { name: "Porra", level: 1 })).toBeVisible();
  });
});
