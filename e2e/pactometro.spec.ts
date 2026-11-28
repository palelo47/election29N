import { expect, test } from "@playwright/test";

const MOCK_ESTADO_DIRECTO = {
  abierto: true,
  fase: 2,
  version: 5,
  pollMs: 30_000,
  actualizadoEn: "2026-11-29T21:15:00.000Z",
  modo: "directo",
  porcEscrutado: 45.3,
  stale: false,
};

const MOCK_RESUMEN_DIRECTO = {
  nacional: {
    ambitoId: "00000000000000000000000b",
    convocatoria: "11-26",
    eleccion: "congreso",
    porcEscrutado: 45.3,
    participacion: 68.4,
    votosValidos: 12_000_000,
    actualizadoEn: "2026-11-29T21:15:00.000Z",
    partidos: [
      { agrupacion: "7", escanos: 140, votos: 4_100_000, porcentaje: 34.2 },
      { agrupacion: "1", escanos: 120, votos: 3_700_000, porcentaje: 30.8 },
      { agrupacion: "6", escanos: 34, votos: 1_500_000, porcentaje: 12.5 },
      { agrupacion: "13", escanos: 26, votos: 1_200_000, porcentaje: 10.0 },
      { agrupacion: "43", escanos: 7, votos: 450_000, porcentaje: 3.7 },
      { agrupacion: "42", escanos: 7, votos: 420_000, porcentaje: 3.5 },
      { agrupacion: "133", escanos: 6, votos: 330_000, porcentaje: 2.8 },
      { agrupacion: "70", escanos: 5, votos: 280_000, porcentaje: 2.3 },
      { agrupacion: "12", escanos: 2, votos: 220_000, porcentaje: 1.8 },
      { agrupacion: "109", escanos: 1, votos: 150_000, porcentaje: 1.2 },
      { agrupacion: "28", escanos: 1, votos: 110_000, porcentaje: 0.9 },
      { agrupacion: "67", escanos: 1, votos: 80_000, porcentaje: 0.7 },
    ],
  },
  anterior: null,
  circunscripciones: [],
  cabecera: {
    porcEscrutado: 45.3,
    circunscripcionesConDatos: 50,
    totalCircunscripciones: 52,
    participacion: 68.4,
    escanosAsignados: 350,
    totalEscanos: 350,
  },
  partidos: {
    "7": { siglas: "PP", nombre: "Partido Popular", color: "#0556a1" },
    "1": { siglas: "PSOE", nombre: "PSOE", color: "#e11318" },
    "6": { siglas: "VOX", nombre: "VOX", color: "#1EC118" },
    "13": { siglas: "FA", nombre: "Frente Amplio", color: "#B8D856" },
    "12": { siglas: "PODEMOS", nombre: "Podemos", color: "#8A64E9" },
    "43": { siglas: "ERC", nombre: "ERC", color: "#FF4D5A" },
    "42": { siglas: "JxCat", nombre: "Junts", color: "#00C5B3" },
    "133": { siglas: "EH BILDU", nombre: "EH Bildu", color: "#8CB500" },
    "70": { siglas: "EAJ-PNV", nombre: "EAJ-PNV", color: "#288a59" },
    "109": { siglas: "BNG", nombre: "BNG", color: "#76b2e1" },
    "28": { siglas: "CCa", nombre: "Coalición Canaria", color: "#E8C900" },
    "67": { siglas: "UPN", nombre: "UPN", color: "#0C007C" },
  },
  stale: false,
  modo: "directo",
};

test.describe("Pactómetro (/pactometro)", () => {
  test("muestra el aviso provisional en directo, cambia a 2023, forma mayorías, sincroniza la URL y abre pantalla grande", async ({
    page,
  }) => {
    await page.route("**/api/live/estado", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_ESTADO_DIRECTO),
      }),
    );
    await page.route("**/api/live/resumen**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_RESUMEN_DIRECTO),
      }),
    );

    await page.goto("/pactometro");

    await expect(page.getByRole("heading", { name: "Pactómetro", level: 1 })).toBeVisible();
    // En directo aparece el aviso de resultado provisional con % escrutado
    await expect(page.getByText(/Provisional · 45,3\s*% escrutado/)).toBeVisible();
    await expect(
      page.getByRole("img", { name: /Medidor semicircular del pactómetro/ }),
    ).toBeVisible();

    // Cambiamos al resultado oficial de 2023 para comprobar sumas deterministas (350 escaños)
    const origenGroup = page.getByRole("radiogroup", { name: "Origen de los escaños" });
    await origenGroup.getByRole("radio", { name: "Resultado 2023" }).click();
    await expect(page).toHaveURL(/origen=2023/);
    await expect(page.getByText("Resultado oficial · 2023")).toBeVisible();

    // Aplicamos el pacto rápido «Bloque de la investidura de 2023» (179 síes → 1.ª votación)
    await page.getByRole("button", { name: "Bloque de la investidura de 2023" }).click();
    const estado = page.getByRole("status");
    await expect(estado).toContainText("Mayoría absoluta en primera votación");
    await expect(estado).toContainText("179");
    await expect(page).toHaveURL(/si=.*PSOE/);
    await expect(page).toHaveURL(/no=.*PP/);

    // Recargamos la página para verificar que la URL compartible reconstruye la misma mayoría
    const urlGuardada = page.url();
    await page.reload();
    await expect(page).toHaveURL(urlGuardada);
    await expect(page.getByRole("status")).toContainText("Mayoría absoluta en primera votación");
    await expect(page.getByRole("status")).toContainText("179");

    // Cambiamos un partido manualmente (Junts → Abstención: 172 síes vs 171 noes → 2.ª votación)
    await page.getByRole("button", { name: "Junts: Abstención" }).click();
    await expect(page.getByRole("status")).toContainText("Sale adelante en segunda votación");
    await expect(page).toHaveURL(/abs=JUNTS/);

    // Pulsamos de nuevo Abstención en Junts para quitar el voto (sin decidir)
    await page.getByRole("button", { name: "Junts: Abstención" }).click();
    await expect(page).not.toHaveURL(/abs=JUNTS/);

    // Modo pantalla grande (?pantalla=1)
    await page.getByRole("button", { name: "Pantalla grande" }).click();
    await expect(page).toHaveURL(/pantalla=1/);
    await expect(page.getByRole("region", { name: "Pactómetro en pantalla grande" })).toBeVisible();
    await page.getByRole("button", { name: "Salir de pantalla grande" }).click();
    await expect(page).not.toHaveURL(/pantalla=1/);

    // Reiniciar limpia toda la selección
    await page.getByRole("button", { name: "Reiniciar" }).click();
    await expect(page.getByRole("status")).toContainText("Selecciona partidos para empezar");
    await expect(page).not.toHaveURL(/si=/);
  });

  for (const tema of ["light", "dark"] as const) {
    test(`en móvil 390 px (${tema}) no desplaza en horizontal y las fichas son táctiles (≥ 44 px)`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/pactometro?si=PSOE,PP&origen=2023");

      await expect(page.getByRole("status")).toContainText("Mayoría absoluta en primera votación");

      const botonSiPsoe = page.getByRole("button", { name: "PSOE: Sí" });
      await expect(botonSiPsoe).toHaveAttribute("aria-pressed", "true");
      const caja = await botonSiPsoe.boundingBox();
      expect(caja).not.toBeNull();
      expect(caja!.height).toBeGreaterThanOrEqual(44);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }
});
