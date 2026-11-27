// HU-34: listado, filtros, paginación, registro de login (incluido fallido), inmutabilidad y no-exposición de secretos.
import { expect, test } from "@playwright/test";
import { cookieSesion, crearCuentaDesechable, desbloquearCuentas, IDS_COMPARTIDOS, llamarApi, loginUI, password, type CuentaDesechable } from "./helpers";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";

test.afterAll(async () => {
  await desbloquearCuentas(IDS_COMPARTIDOS);
});

test.describe("HU-34 · auditoría", () => {
  // Cuenta desechable para el fallo de contraseña: no se falla la contraseña de una cuenta compartida.
  let cuentaFallo: CuentaDesechable;

  test.beforeAll(async ({ browser }) => {
    cuentaFallo = await crearCuentaDesechable("AUDITOR", "fallo-auditoria");
    // Genera eventos de inicio de sesión (exitoso y fallido) antes de consultar.
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await loginUI(p, "OPERATIVO");
    await p.getByRole("button", { name: "Cerrar sesión" }).click();
    await p.goto("/login");
    await p.getByLabel("Correo electrónico").fill(cuentaFallo.correo);
    await p.getByLabel("Contraseña", { exact: true }).fill("ContrasenaIncorrecta9");
    await p.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(p.getByRole("alert").filter({ hasText: "Credenciales inválidas" })).toBeVisible();
    await ctx.close();
  });

  test("AUDITOR consulta el registro con sus columnas", async ({ page }) => {
    await loginUI(page, "AUDITOR");
    await page.getByRole("link", { name: "Auditoría" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Auditoría" })).toBeVisible();
    for (const h of ["Fecha y hora", "Usuario", "Acción", "Módulo", "Resultado"]) {
      await expect(page.getByRole("columnheader", { name: h, exact: true })).toBeVisible();
    }
  });

  test("los inicios de sesión exitosos aparecen en la auditoría", async ({ page }) => {
    await loginUI(page, "AUDITOR");
    await page.goto("/panel/auditoria?accion=INICIO_SESION");
    await expect(page.getByRole("cell", { name: /INICIO_SESION/ }).first()).toBeVisible();
    await expect(page.getByRole("cell", { name: "Operativo E2E" }).first()).toBeVisible();
  });

  test("los cierres de sesión quedan registrados (HU-02 criterio 5)", async ({ page }) => {
    await loginUI(page, "AUDITOR");
    await page.goto("/panel/auditoria?accion=CIERRE_SESION");
    await expect(page.getByRole("cell", { name: /CIERRE_SESION/ }).first()).toBeVisible();
    await expect(page.getByRole("cell", { name: "Operativo E2E" }).first()).toBeVisible();
  });

  test("el intento de inicio de sesión fallido aparece como FALLIDO (HU-01 criterio 8)", async ({ page }) => {
    await loginUI(page, "AUDITOR");
    // El intento fallido se guarda como LOGIN_FALLIDO (no empieza por INICIO_SESION): se filtra por la cuenta desechable.
    await page.goto(`/panel/auditoria?usuario_id=${encodeURIComponent(cuentaFallo.id)}`);
    const fila = page.getByRole("row").filter({ has: page.getByRole("cell", { name: /LOGIN_FALLIDO/ }) });
    await expect(fila.getByRole("cell", { name: cuentaFallo.nombre, exact: true })).toBeVisible();
    await expect(fila.locator('td[data-label="Resultado"]')).toContainText("Fallido");
  });

  test("filtro por módulo y por rango de fechas", async ({ page }) => {
    await loginUI(page, "AUDITOR");
    await page.goto("/panel/auditoria");
    // El filtro usa módulos de la matriz; "cuentas" consulta la entidad "usuario" (entidadDeModulo).
    await page.getByLabel("Módulo").selectOption("cuentas");
    await page.getByRole("button", { name: /Filtrar|Aplicar/ }).click();
    await expect(page.locator('tbody td[data-label="Módulo"]').filter({ hasText: "Cuentas" }).first()).toBeVisible();

    // Rango en el futuro: sin resultados.
    await page.goto("/panel/auditoria?desde=2099-01-01");
    await expect(page.getByText("No hay registros que coincidan con los filtros.")).toBeVisible();
  });

  test("paginación con filtros conservados", async ({ page }) => {
    await loginUI(page, "AUDITOR");
    await page.goto("/panel/auditoria?accion=INICIO_SESION&pageSize=1&page=1");
    await expect(page.getByText(/Página 1 de [2-9]|Página 1 de \d{2,}/)).toBeVisible();
    await page.getByRole("link", { name: "Siguiente ›" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page).toHaveURL(/accion=INICIO_SESION/);
    await expect(page.getByText(/Página 2 de/)).toBeVisible();
    await page.getByRole("link", { name: "‹ Anterior" }).click();
    await expect(page.getByText(/Página 1 de/)).toBeVisible();
  });

  test("negativo: OPERATIVO no accede a la auditoría ni a su API", async ({ page, request }) => {
    await loginUI(page, "OPERATIVO");
    const cookie = await cookieSesion(page);
    const r = await llamarApi(request, "GET", `${BASE}/api/v1/auditoria`, cookie);
    expect(r.status()).toBe(403);
    expect(await r.text()).not.toContain("accion");
    await page.goto("/panel/auditoria");
    await expect(page.getByRole("heading", { name: "Acceso denegado" })).toBeVisible();
  });

  test("inmutable: no hay controles de edición y la API no admite modificar ni borrar", async ({ page, request }) => {
    await loginUI(page, "AUDITOR");
    await page.goto("/panel/auditoria");
    await expect(page.getByRole("button", { name: /editar|eliminar|borrar/i })).toHaveCount(0);
    const cookie = await cookieSesion(page);
    // La ruta solo exporta GET: con sesión válida, Next responde 405 (no hay handler para el método).
    const del = await llamarApi(request, "DELETE", `${BASE}/api/v1/auditoria`, cookie);
    expect(del.status()).toBe(405);
    const patch = await llamarApi(request, "PATCH", `${BASE}/api/v1/auditoria`, cookie, { accion: "X" });
    expect(patch.status()).toBe(405);
  });

  test("no se guardan contraseñas en el registro", async ({ page }) => {
    await loginUI(page, "AUDITOR");
    await page.goto("/panel/auditoria?accion=INICIO_SESION");
    const cuerpo = await page.locator("main").innerText();
    expect(cuerpo).not.toContain(password());
    expect(cuerpo).not.toContain("ContrasenaIncorrecta9");
  });
});
