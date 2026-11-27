// Rol DPO en usuarios y roles: mismos permisos que el Superadministrador salvo las cuentas SUPERADMIN.
// Cuentas compartidas: solo inicio de sesión. Lo que se modifica se crea en el propio test.
import { expect, test, type Page } from "@playwright/test";
import { contextoConRol, crearCuentaDesechable, cookieSesion, correo, llamarApi, loginUI, loginUICorreo } from "./helpers";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";
const CLAVE = "Clave-Segura-2026"; // cumple la política HU-03: 12 o más caracteres, letra y número
const MSG_SUPER = "Solo un Superadministrador puede modificar una cuenta Superadministrador";
const NAV_PANEL = ["Inicio", "Registro de tratamientos", "Solicitudes ARCO+", "Incidentes", "Reportes de mitigación", "Riesgos y KPIs", "Usuarios y roles", "Auditoría"];
const ROLES_FORMULARIO = ["Delegado de Protección de Datos", "Auditor (1)", "Operativo (2)"];

// Fila cuyo nombre (celda exacta) coincide; mismo criterio que usuarios.spec.ts.
async function fila(page: Page, nombre: string) {
  return page.getByRole("row").filter({ has: page.getByRole("cell", { name: nombre, exact: true }) });
}

// Alta por el formulario de /panel/usuarios/nuevo; termina en el listado con el aviso de creado.
async function crearPorFormulario(page: Page, nombre: string, correoNuevo: string, rol: string) {
  await page.goto("/panel/usuarios/nuevo");
  await page.getByLabel("Nombre completo").fill(nombre);
  await page.getByLabel("Correo electrónico").fill(correoNuevo);
  await page.getByLabel("Rol").selectOption(rol);
  await page.getByLabel(/^Contraseña/).fill(CLAVE);
  await page.getByLabel("Confirmar contraseña").fill(CLAVE);
  await page.getByRole("button", { name: "Crear usuario" }).click();
  await expect(page).toHaveURL(/\/panel\/usuarios\?aviso=creado/);
}

test.describe("DPO · alta y acceso", () => {
  test("SUPERADMIN crea una cuenta DPO; esa cuenta inicia sesión y ve los mismos módulos", async ({ browser }) => {
    const token = Date.now();
    const nombre = `DPO Alta ${token}`;
    const correoNuevo = `dpo.alta.${token}@test.local`;

    const sup = await contextoConRol(browser, "SUPERADMIN", BASE);
    const navSup = await sup.page.getByRole("navigation").getByRole("link").allTextContents();
    await crearPorFormulario(sup.page, nombre, correoNuevo, "DPO");
    await expect(await fila(sup.page, nombre)).toContainText("Delegado de Protección de Datos");
    await sup.ctx.close();

    const ctx = await browser.newContext({ baseURL: BASE, locale: "es-CL" });
    const page = await ctx.newPage();
    await loginUICorreo(page, correoNuevo, CLAVE);
    const nav = page.getByRole("navigation");
    for (const n of NAV_PANEL) await expect(nav.getByRole("link", { name: n })).toBeVisible();
    expect(await nav.getByRole("link").allTextContents()).toEqual(navSup);
    await ctx.close();
  });
});

test.describe("DPO · gestión de usuarios", () => {
  test("ve la lista, filtra por DPO y la matriz muestra la columna DPO con Total", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.goto("/panel/usuarios");
    await expect(page.getByRole("heading", { level: 1, name: "Usuarios y roles" })).toBeVisible();
    for (const h of ["Nombre", "Correo", "Rol", "Estado", "Último acceso"]) {
      await expect(page.getByRole("columnheader", { name: h, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("link", { name: "Nuevo usuario" })).toBeVisible();
    await expect(page.getByRole("cell", { name: correo("AUDITOR") })).toBeVisible();

    await page.getByLabel("Rol", { exact: true }).selectOption("DPO");
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page.getByRole("link", { name: "Limpiar filtros" })).toBeVisible();
    await expect(page.getByRole("cell", { name: correo("DPO") })).toBeVisible();
    await expect(page.getByRole("cell", { name: correo("AUDITOR") })).toHaveCount(0);

    await page.goto("/panel/usuarios");
    const matriz = page.getByRole("table", { name: "Permisos por módulo y rol" });
    await expect(matriz.locator("thead th")).toHaveText(["Módulo", "Superadministrador", "Delegado de Protección de Datos", "Auditor (1)", "Operativo (2)"]);
    // Tercera celda de cada fila de módulo = columna DPO: "Total" en los 8 módulos de la matriz.
    await expect(matriz.locator("tbody td:nth-child(3)")).toHaveText(Array(8).fill("Total"));
  });
});

// Un cambio por test. Las mutaciones usan cuentas desechables.
test.describe("DPO · cambios guardados", () => {
  test("crea una cuenta OPERATIVO por el formulario", async ({ page }) => {
    const token = Date.now();
    const nombre = `Operativo DPO ${token}`;
    await loginUI(page, "DPO");
    await crearPorFormulario(page, nombre, `operativo.dpo.${token}@test.local`, "OPERATIVO");
    await expect(page.getByText("Usuario creado. Ya aparece en el listado.")).toBeVisible();
    await expect(await fila(page, nombre)).toContainText("Operativo (2)");
  });

  test("cambia el rol de una cuenta OPERATIVO a Auditor", async ({ page }) => {
    const cuenta = await crearCuentaDesechable("OPERATIVO", "rol-dpo");
    await loginUI(page, "DPO");
    await page.goto(`/panel/usuarios/${cuenta.id}`);
    await page.waitForLoadState("networkidle"); // hidratación antes de interactuar con el select
    await page.getByLabel(/^Rol/).selectOption("AUDITOR");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Cambios guardados.")).toBeVisible();
    await expect(await fila(page, cuenta.nombre)).toContainText("Auditor (1)");
  });

  test("desactiva una cuenta tras confirmarlo", async ({ page }) => {
    const cuenta = await crearCuentaDesechable("OPERATIVO", "desactivar-dpo");
    await loginUI(page, "DPO");
    await page.goto(`/panel/usuarios/${cuenta.id}`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Desactivar cuenta" }).click();
    await page.getByRole("button", { name: "Sí, desactivar" }).click();
    await expect(page.getByText("Cuenta desactivada. No podrá iniciar sesión.")).toBeVisible();
    await expect(await fila(page, cuenta.nombre)).toContainText("Inactivo");
  });
});

test.describe("DPO · cuentas SUPERADMIN protegidas (UI)", () => {
  test("no puede desactivar ni editar la cuenta del Superadministrador; ve el error y la cuenta sigue activa", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.goto("/panel/usuarios/USR-E2E-SUP");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { level: 1, name: "Editar usuario" })).toBeVisible();

    await page.getByRole("button", { name: "Desactivar cuenta" }).click();
    await page.getByRole("button", { name: "Sí, desactivar" }).click();
    await expect(page.getByRole("alert").filter({ hasText: MSG_SUPER })).toBeVisible();

    await page.goto("/panel/usuarios/USR-E2E-SUP");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Estado actual: Activa")).toBeVisible();

    await page.getByLabel("Nombre completo").fill("Superadmin Editado Por DPO");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByRole("alert").filter({ hasText: MSG_SUPER })).toBeVisible();
  });
});

test.describe("DPO · cuentas SUPERADMIN protegidas (API)", () => {
  test("la API responde 409 a desactivar o editar el SUPERADMIN y la cuenta queda igual", async ({ page, request }) => {
    await loginUI(page, "DPO");
    const cookie = await cookieSesion(page);

    const desactivar = await llamarApi(request, "PATCH", `${BASE}/api/v1/usuarios/USR-E2E-SUP`, cookie, { activo: false });
    expect(desactivar.status()).toBe(409);
    expect((await desactivar.json()).error).toBe(MSG_SUPER);

    const renombrar = await llamarApi(request, "PATCH", `${BASE}/api/v1/usuarios/USR-E2E-SUP`, cookie, { nombre: "Superadmin Editado Por DPO" });
    expect(renombrar.status()).toBe(409);

    const actual = await (await llamarApi(request, "GET", `${BASE}/api/v1/usuarios/USR-E2E-SUP`, cookie)).json();
    expect(actual).toMatchObject({ activo: true, nombre: "Superadmin E2E" });
  });
});

test.describe("DPO · roles asignables", () => {
  test("el selector de rol no ofrece Superadministrador, ni en alta ni en edición", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.goto("/panel/usuarios/nuevo");
    await expect(page.locator("#tipo_rol option")).toHaveText(ROLES_FORMULARIO);

    await page.goto("/panel/usuarios/USR-E2E-AUD");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { level: 1, name: "Editar usuario" })).toBeVisible();
    await expect(page.locator("#tipo_rol option")).toHaveText(ROLES_FORMULARIO);
  });

  test("la API rechaza asignar SUPERADMIN aunque lo pida un DPO (422)", async ({ page, request }) => {
    await loginUI(page, "DPO");
    const cookie = await cookieSesion(page);
    const r = await llamarApi(request, "POST", `${BASE}/api/v1/usuarios`, cookie, {
      nombre: "Superadmin Falso E2E",
      correo_electronico: `falso.sup.${Date.now()}@test.local`,
      tipo_rol: "SUPERADMIN",
      password: CLAVE,
      password_confirmacion: CLAVE,
    });
    expect(r.status()).toBe(422);
    expect((await r.json()).errors?.tipo_rol).toBeTruthy();
  });
});

test.describe("AUDITOR y OPERATIVO no acceden a usuarios", () => {
  for (const rol of ["AUDITOR", "OPERATIVO"] as const) {
    test(`${rol}: sin enlace en la navegación, páginas denegadas y API 403`, async ({ browser, request }) => {
      const { ctx, page } = await contextoConRol(browser, rol, BASE);
      await expect(page.getByRole("navigation").getByRole("link", { name: "Usuarios y roles" })).toHaveCount(0);

      for (const ruta of ["/panel/usuarios", "/panel/usuarios/nuevo", "/panel/usuarios/USR-E2E-DPO"]) {
        await page.goto(ruta);
        await expect(page.getByRole("heading", { name: "Acceso denegado" })).toBeVisible();
        await expect(page.getByRole("table")).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Crear usuario" })).toHaveCount(0);
      }

      const cookie = await cookieSesion(page);
      const listado = await llamarApi(request, "GET", `${BASE}/api/v1/usuarios`, cookie);
      expect(listado.status()).toBe(403);
      expect(await listado.text()).not.toContain("correo_electronico");

      const alta = await llamarApi(request, "POST", `${BASE}/api/v1/usuarios`, cookie, {
        nombre: `Intruso ${rol} E2E`,
        correo_electronico: `intruso.${rol.toLowerCase()}.${Date.now()}@test.local`,
        tipo_rol: "AUDITOR",
        password: CLAVE,
        password_confirmacion: CLAVE,
      });
      expect(alta.status()).toBe(403);
      await ctx.close();
    });
  }
});
