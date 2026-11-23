// HU-01 (login), HU-02 (logout y sesión expirada).
import { expect, test } from "@playwright/test";
import { correo, crearCuentaDesechable, desbloquearCuentas, IDS_COMPARTIDOS, loginUI, tokenExpirado } from "./helpers";

// Ningún test de este archivo falla la contraseña de una cuenta compartida (ver helpers.ts).
test.afterAll(async () => {
  await desbloquearCuentas(IDS_COMPARTIDOS);
});

test.describe("HU-01 · Inicio de sesión", () => {
  test("credenciales correctas redirigen a la vista inicial del rol", async ({ page }) => {
    await loginUI(page, "SUPERADMIN");
    await expect(page.getByText("Superadministrador", { exact: true })).toBeVisible();
  });

  test("credenciales incorrectas muestran mensaje genérico y no abren sesión", async ({ page }) => {
    // Cuenta desechable: el fallo de contraseña no cuenta contra una cuenta compartida.
    const cuenta = await crearCuentaDesechable("AUDITOR", "fallo-clave");
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(cuenta.correo);
    await page.getByLabel("Contraseña", { exact: true }).fill("ContrasenaIncorrecta9");
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Credenciales inválidas" })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    // Mensaje genérico: ningún error ligado a un campo concreto.
    await expect(page.locator(".error-campo")).toHaveCount(0);
    await page.goto("/panel");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("correo inexistente recibe el mismo mensaje genérico (sin enumerar cuentas)", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill("noexiste.e2e@test.local");
    await page.getByLabel("Contraseña", { exact: true }).fill("ContrasenaIncorrecta9");
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Credenciales inválidas" })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("campos vacíos muestran error por campo y no envían credenciales", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByText("Ingresa tu correo electrónico")).toBeVisible();
    await expect(page.getByText("Ingresa tu contraseña")).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("formato de correo inválido se rechaza junto al campo", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill("sin-arroba");
    await page.getByLabel("Contraseña", { exact: true }).fill("ContrasenaIncorrecta9");
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByText("Correo no válido")).toBeVisible();
  });

  test("sin sesión, /panel redirige a login", async ({ page }) => {
    await page.goto("/panel/usuarios");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
  });
});

test.describe("HU-02 · Cierre de sesión", () => {
  test("cerrar sesión invalida la sesión y el botón Atrás no restaura vistas autenticadas", async ({ page }) => {
    await loginUI(page, "AUDITOR");
    await page.goto("/panel/arco");
    await expect(page.getByRole("heading", { level: 1, name: "Solicitudes ARCO+" })).toBeVisible();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login$/);

    // Ruta protegida ya sin sesión.
    await page.goto("/panel/arco");
    await expect(page).toHaveURL(/\/login$/);

    // Atrás hasta la vista autenticada anterior al cierre: no debe mostrarla.
    for (let i = 0; i < 4 && !/\/panel/.test(page.url()); i++) {
      await page.goBack();
    }
    await expect(page.getByRole("heading", { level: 1, name: "Solicitudes ARCO+" })).toHaveCount(0, { timeout: 5_000 });
    await expect(page.getByRole("button", { name: "Cerrar sesión" })).toHaveCount(0);
  });

  test("la cookie de sesión se borra al cerrar sesión", async ({ page }) => {
    await loginUI(page, "OPERATIVO");
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login$/);
    const cookies = await page.context().cookies();
    expect(cookies.find((c) => c.name === "rat_session")?.value ?? "").toBe("");
  });
});

test.describe("HU-02 · Sesión expirada", () => {
  test("un token caducado redirige a login", async ({ page, context }) => {
    await loginUI(page, "AUDITOR");
    const caducado = await tokenExpirado(page);
    await context.clearCookies();
    await context.addCookies([{ name: "rat_session", value: caducado, url: "http://localhost:3100" }]);
    await page.goto("/panel");
    await expect(page).toHaveURL(/\/login(\?.*)?$/);
  });

  test("al expirar la sesión se informa al usuario de que finalizó", async ({ page, context }) => {
    await loginUI(page, "AUDITOR");
    const caducado = await tokenExpirado(page);
    await context.clearCookies();
    await context.addCookies([{ name: "rat_session", value: caducado, url: "http://localhost:3100" }]);
    await page.goto("/panel/rat");
    await expect(page).toHaveURL(/\/login\?motivo=sesion-finalizada$/);
    // HU-02 criterio 4: "el sistema redirige al login e informa que la sesión finalizó".
    await expect(page.getByText(/sesión (finalizó|expiró|ha expirado|finalizada)/i)).toBeVisible();
  });
});
