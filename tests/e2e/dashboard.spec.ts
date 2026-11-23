// HU-33: dashboard general por rol.
import { expect, test } from "@playwright/test";
import { correo, loginUI, type Clave } from "./helpers";

// Indicadores de todos los roles con dashboard · consultar. Los RAT solo los ven quienes consultan RAT (matriz).
const INDICADORES = ["Solicitudes ARCO+ pendientes", "Solicitudes ARCO+ vencidas"];
const INDICADOR_RAT = "RAT en revisión";

for (const rol of ["SUPERADMIN", "AUDITOR", "OPERATIVO"] as Clave[]) {
  test.describe(`HU-33 · dashboard (${rol})`, () => {
    test.beforeEach(async ({ page }) => {
      await loginUI(page, rol);
    });

    test("muestra los indicadores del MVP", async ({ page }) => {
      for (const etiqueta of INDICADORES) {
        await expect(page.getByText(etiqueta, { exact: true })).toBeVisible();
      }
      await expect(page.getByRole("heading", { name: "Alertas prioritarias" })).toBeVisible();
      if (rol === "OPERATIVO") {
        await expect(page.getByText(INDICADOR_RAT, { exact: true })).toHaveCount(0);
        await expect(page.getByRole("heading", { name: "Estado de tratamientos" })).toHaveCount(0);
      } else {
        await expect(page.getByText(INDICADOR_RAT, { exact: true })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Estado de tratamientos" })).toBeVisible();
      }
    });

    test("no expone correos ni datos personales de las cuentas", async ({ page }) => {
      const cuerpo = await page.locator("main").innerText();
      expect(cuerpo).not.toContain("@test.local");
      expect(cuerpo).not.toContain(correo("SUPERADMIN"));
    });

    test("un indicador navega al módulo correspondiente", async ({ page }) => {
      await page.getByRole("link", { name: /Solicitudes ARCO\+ pendientes/ }).click();
      await expect(page).toHaveURL(/\/panel\/arco$/);
      await expect(page.getByRole("heading", { level: 1, name: "Solicitudes ARCO+" })).toBeVisible();
    });
  });
}

test.describe("HU-33 · accesos rápidos según permisos", () => {
  test("AUDITOR ve Nuevo RAT y no Crear usuario", async ({ page }) => {
    await loginUI(page, "AUDITOR");
    await expect(page.getByRole("link", { name: /Nuevo RAT/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Crear usuario/ })).toHaveCount(0);
  });

  test("OPERATIVO no ve accesos a RAT ni a usuarios", async ({ page }) => {
    await loginUI(page, "OPERATIVO");
    await expect(page.getByRole("link", { name: /Nuevo RAT/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Crear usuario/ })).toHaveCount(0);
  });

  test("SUPERADMIN ve Crear usuario", async ({ page }) => {
    await loginUI(page, "SUPERADMIN");
    await expect(page.getByRole("link", { name: /Crear usuario/ })).toBeVisible();
  });
});
