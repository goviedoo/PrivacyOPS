// HU-05: navegación filtrada, acceso denegado, API 401/403, auditoría de denegaciones, sesión revocada.
import { expect, test } from "@playwright/test";
import { contextoConRol, contextoConCorreo, crearCuentaDesechable, llamarApi, cookieSesion, loginUI } from "./helpers";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";

test.describe("HU-05 · navegación por rol", () => {
  test("SUPERADMIN ve todos los módulos del MVP", async ({ page }) => {
    await loginUI(page, "SUPERADMIN");
    const nav = page.getByRole("navigation");
    for (const n of ["Registro de tratamientos", "Solicitudes ARCO+", "Incidentes", "Reportes de mitigación", "Riesgos y KPIs", "Usuarios y roles", "Auditoría"]) {
      await expect(nav.getByRole("link", { name: n })).toBeVisible();
    }
  });

  test("AUDITOR no ve Usuarios y roles", async ({ page }) => {
    await loginUI(page, "AUDITOR");
    const nav = page.getByRole("navigation");
    await expect(nav.getByRole("link", { name: "Registro de tratamientos" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Auditoría" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Usuarios y roles" })).toHaveCount(0);
  });

  test("OPERATIVO solo ve Inicio y Solicitudes ARCO+", async ({ page }) => {
    await loginUI(page, "OPERATIVO");
    const nav = page.getByRole("navigation");
    await expect(nav.getByRole("link", { name: "Solicitudes ARCO+" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Registro de tratamientos" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Usuarios y roles" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Auditoría" })).toHaveCount(0);
  });
});

test.describe("HU-05 · URLs prohibidas", () => {
  const prohibidas: [string, string][] = [
    ["AUDITOR", "/panel/usuarios"],
    ["AUDITOR", "/panel/usuarios/nuevo"],
    ["OPERATIVO", "/panel/rat"],
    ["OPERATIVO", "/panel/rat/nuevo"],
    ["OPERATIVO", "/panel/auditoria"],
    ["OPERATIVO", "/panel/usuarios"],
    ["OPERATIVO", "/panel/incidentes"],
    ["OPERATIVO", "/panel/incidentes/INC-001"],
    ["OPERATIVO", "/panel/reportes"],
    ["OPERATIVO", "/panel/riesgos"],
  ];
  for (const [rol, ruta] of prohibidas) {
    test(`${rol} en ${ruta} ve "Acceso denegado" y no datos`, async ({ browser }) => {
      const { ctx, page } = await contextoConRol(browser, rol as "AUDITOR" | "OPERATIVO", BASE);
      await page.goto(ruta);
      await expect(page.getByRole("heading", { name: "Acceso denegado" })).toBeVisible();
      await expect(page.getByRole("table")).toHaveCount(0);
      await expect(page.getByText("Usuarios internos")).toHaveCount(0);
      await expect(page.getByText("Tratamientos registrados")).toHaveCount(0);
      await ctx.close();
    });
  }

  test("la API rechaza sin sesión (401) y sin permiso (403) sin devolver datos", async ({ browser, request }) => {
    const { ctx, page } = await contextoConRol(browser, "OPERATIVO", BASE);
    const cookie = await cookieSesion(page);

    const sinSesion = await llamarApi(request, "GET", `${BASE}/api/v1/usuarios`);
    expect(sinSesion.status()).toBe(401);

    const listado = await llamarApi(request, "GET", `${BASE}/api/v1/usuarios`, cookie);
    expect(listado.status()).toBe(403);
    expect(await listado.text()).not.toContain("correo_electronico");

    const rat = await llamarApi(request, "GET", `${BASE}/api/v1/rat`, cookie);
    expect(rat.status()).toBe(403);

    const crear = await llamarApi(request, "POST", `${BASE}/api/v1/usuarios`, cookie, {
      nombre: "Intruso E2E", correo_electronico: "intruso.e2e@test.local", tipo_rol: "AUDITOR", password: "Intruso-clave-123", password_confirmacion: "Intruso-clave-123",
    });
    expect(crear.status()).toBe(403);
    await ctx.close();
  });

  test("los intentos denegados quedan en auditoría (HU-05 criterio 4)", async ({ browser }) => {
    const { ctx, page } = await contextoConRol(browser, "SUPERADMIN", BASE);
    await page.goto("/panel/auditoria?accion=ACCESO_DENEGADO");
    await expect(page.getByRole("cell", { name: /ACCESO_DENEGADO/ }).first()).toBeVisible();
    await ctx.close();
  });
});

test.describe("HU-05 · sesión revocada desde otra pestaña", () => {
  test("una cuenta desactivada pierde la sesión en otra pestaña abierta", async ({ browser }) => {
    // Cuenta propia de este test: se desactiva aquí y no debe afectar a REVOCABLE (L4 de vulnerabilidades).
    const revocable = await crearCuentaDesechable("OPERATIVO", "revocable-sesion");
    // Sesión de la cuenta revocable (contexto A).
    const a = await contextoConCorreo(browser, revocable.correo, BASE);
    await a.page.goto("/panel/arco");
    await expect(a.page.getByRole("heading", { level: 1, name: "Solicitudes ARCO+" })).toBeVisible();

    // El Superadministrador la desactiva (contexto B) con confirmación.
    const b = await contextoConRol(browser, "SUPERADMIN", BASE);
    await b.page.goto(`/panel/usuarios/${revocable.id}`);
    await b.page.getByRole("button", { name: "Desactivar cuenta" }).click();
    await b.page.getByRole("button", { name: "Sí, desactivar" }).click();
    await expect(b.page.getByText("Cuenta desactivada. No podrá iniciar sesión.")).toBeVisible();

    // Contexto A: la siguiente navegación ya no tiene sesión.
    await a.page.goto("/panel/arco");
    await expect(a.page).toHaveURL(/\/login(\?.*)?$/);
    await a.ctx.close();
    await b.ctx.close();
  });

  test("un cambio de rol invalida la sesión abierta de la cuenta", async ({ browser }) => {
    const a = await contextoConRol(browser, "CAMBIOROL", BASE);
    await a.page.goto("/panel");
    await expect(a.page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();

    const b = await contextoConRol(browser, "SUPERADMIN", BASE);
    await b.page.goto("/panel/usuarios/USR-E2E-CRL");
    await b.page.waitForLoadState("networkidle");
    await b.page.getByLabel(/^Rol/).selectOption("AUDITOR");
    await b.page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(b.page.getByText("Cambios guardados.")).toBeVisible();

    // HU-04 criterio 4: la sesión previa deja de valer para forzar la actualización de la vista.
    await a.page.goto("/panel");
    await expect(a.page).toHaveURL(/\/login(\?.*)?$/);
    await a.ctx.close();
    await b.ctx.close();
  });
});
