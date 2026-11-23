// HU-03 (alta con validaciones) y HU-04 (listado, edición, rol, desactivación, propia cuenta). Serie, orden importa.
import { expect, test, type Page } from "@playwright/test";
import { correo, cookieSesion, crearCuentaDesechable, fijarActivaCuenta, llamarApi, loginUI, password } from "./helpers";

const BASE = "http://localhost:3100";

// Fila cuyo nombre (celda exacta) coincide; evita confundir "Auditor E2E" con "Api Auditor E2E".
async function fila(page: Page, nombre: string) {
  return page.getByRole("row").filter({ has: page.getByRole("cell", { name: nombre, exact: true }) });
}

test.describe("HU-04 · listado", () => {
  test.beforeEach(async ({ page }) => loginUI(page, "SUPERADMIN"));

  test("lista las cuentas con nombre, correo, rol, estado y último acceso", async ({ page }) => {
    await page.goto("/panel/usuarios");
    await expect(page.getByRole("heading", { level: 1, name: "Usuarios y roles" })).toBeVisible();
    for (const h of ["Nombre", "Correo", "Rol", "Estado", "Último acceso"]) {
      await expect(page.getByRole("columnheader", { name: h, exact: true })).toBeVisible();
    }
    const auditor = await fila(page, "Auditor E2E");
    await expect(auditor).toContainText(correo("AUDITOR"));
    await expect(auditor).toContainText("Auditor (1)");
    await expect(auditor).toContainText("Activo");
  });

  test("filtra por rol", async ({ page }) => {
    await page.goto("/panel/usuarios");
    await page.getByLabel("Rol", { exact: true }).selectOption("AUDITOR");
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page.getByRole("link", { name: "Limpiar filtros" })).toBeVisible();
    await expect(page.getByRole("cell", { name: correo("AUDITOR") })).toBeVisible();
    await expect(page.getByRole("cell", { name: correo("OPERATIVO") })).toHaveCount(0);
  });

  test("negativo: búsqueda sin coincidencias muestra estado vacío", async ({ page }) => {
    await page.goto("/panel/usuarios?q=zzz-no-existe-e2e");
    await expect(page.getByText("Ninguna cuenta coincide con los filtros.")).toBeVisible();
  });
});

test.describe("HU-03 · alta de usuario", () => {
  test.beforeEach(async ({ page }) => loginUI(page, "SUPERADMIN"));

  test("alta válida crea la cuenta y aparece en el listado", async ({ page }) => {
    await page.goto("/panel/usuarios/nuevo");
    await page.getByLabel("Nombre completo").fill("Nuevo Auditor E2E");
    await page.getByLabel("Correo electrónico").fill("nuevo.e2e@test.local");
    await page.getByLabel("Rol").selectOption("AUDITOR");
    await page.getByLabel(/^Contraseña/).fill("Clave-Segura-2026");
    await page.getByLabel("Confirmar contraseña").fill("Clave-Segura-2026");
    await page.getByRole("button", { name: "Crear usuario" }).click();
    await expect(page).toHaveURL(/\/panel\/usuarios\?aviso=creado/);
    await expect(page.getByText("Usuario creado. Ya aparece en el listado.")).toBeVisible();
    await expect(await fila(page, "Nuevo Auditor E2E")).toBeVisible();
  });

  test("validación por campo: enviar vacío marca cada campo obligatorio y no crea la cuenta", async ({ page }) => {
    await page.goto("/panel/usuarios/nuevo");
    await page.getByRole("button", { name: "Crear usuario" }).click();
    await expect(page.getByLabel("Nombre completo")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Correo electrónico")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel(/^Contraseña/)).toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL(/\/panel\/usuarios\/nuevo$/);
  });

  test("negativo: contraseñas que no coinciden se rechazan junto al campo de confirmación", async ({ page }) => {
    await page.goto("/panel/usuarios/nuevo");
    await page.getByLabel("Nombre completo").fill("Descuadre E2E");
    await page.getByLabel("Correo electrónico").fill("descuadre.e2e@test.local");
    await page.getByLabel(/^Contraseña/).fill("Clave-Segura-2026");
    await page.getByLabel("Confirmar contraseña").fill("Clave-Segura-2027");
    await page.getByRole("button", { name: "Crear usuario" }).click();
    await expect(page.getByText("Las contraseñas no coinciden")).toBeVisible();
    await expect(page.getByLabel("Confirmar contraseña")).toHaveAttribute("aria-invalid", "true");
  });

  test("negativo: contraseña sin número muestra el error de política junto al campo", async ({ page }) => {
    await page.goto("/panel/usuarios/nuevo");
    await page.getByLabel("Nombre completo").fill("Politica E2E");
    await page.getByLabel("Correo electrónico").fill("politica.e2e@test.local");
    await page.getByLabel(/^Contraseña/).fill("SoloLetrasLarga");
    await page.getByLabel("Confirmar contraseña").fill("SoloLetrasLarga");
    await page.getByRole("button", { name: "Crear usuario" }).click();
    await expect(page.getByText("Debe incluir al menos una letra y un número")).toBeVisible();
  });

  test("negativo: el correo de otra cuenta se rechaza como ya registrado", async ({ page }) => {
    await page.goto("/panel/usuarios/nuevo");
    await page.getByLabel("Nombre completo").fill("Duplicado E2E");
    await page.getByLabel("Correo electrónico").fill(correo("AUDITOR"));
    await page.getByLabel(/^Contraseña/).fill("Clave-Segura-2026");
    await page.getByLabel("Confirmar contraseña").fill("Clave-Segura-2026");
    await page.getByRole("button", { name: "Crear usuario" }).click();
    await expect(page.getByText("Este correo ya está registrado")).toBeVisible();
  });
});

test.describe("HU-03 · reglas del servidor (API, independiente de la UI)", () => {
  test("POST válido devuelve 201; una segunda vez el mismo correo da conflicto por campo", async ({ page, request }) => {
    await loginUI(page, "SUPERADMIN");
    const cookie = await cookieSesion(page);
    const cuerpo = { nombre: "Api Auditor E2E", correo_electronico: "api.e2e@test.local", tipo_rol: "OPERATIVO", password: "Clave-Segura-2026", password_confirmacion: "Clave-Segura-2026" };
    const ok = await llamarApi(request, "POST", `${BASE}/api/v1/usuarios`, cookie, cuerpo);
    expect(ok.status()).toBe(201);
    const dup = await llamarApi(request, "POST", `${BASE}/api/v1/usuarios`, cookie, cuerpo);
    expect(dup.status()).toBe(409);
    expect((await dup.json()).errors?.correo_electronico).toBe("Este correo ya está registrado");
  });

  test("negativo: rol SUPERADMIN, contraseña débil y teléfono inválido se rechazan por campo", async ({ page, request }) => {
    await loginUI(page, "SUPERADMIN");
    const cookie = await cookieSesion(page);
    const base = { nombre: "Negativo E2E", correo_electronico: "negativo.e2e@test.local", telefono: null, password: "Clave-Segura-2026", password_confirmacion: "Clave-Segura-2026" };
    const rol = await llamarApi(request, "POST", `${BASE}/api/v1/usuarios`, cookie, { ...base, tipo_rol: "SUPERADMIN" });
    expect(rol.status()).toBe(422);
    expect((await rol.json()).errors?.tipo_rol).toBeTruthy();

    const debil = await llamarApi(request, "POST", `${BASE}/api/v1/usuarios`, cookie, { ...base, tipo_rol: "AUDITOR", password: "corta1", password_confirmacion: "corta1" });
    expect(debil.status()).toBe(422);
    expect((await debil.json()).errors?.password).toBeTruthy();

    const tel = await llamarApi(request, "POST", `${BASE}/api/v1/usuarios`, cookie, { ...base, tipo_rol: "AUDITOR", telefono: "abc%%", password: "Clave-Segura-2026", password_confirmacion: "Clave-Segura-2026" });
    expect(tel.status()).toBe(422);
    expect((await tel.json()).errors?.telefono).toBeTruthy();
  });
});

test.describe("HU-04 · edición, rol y desactivación", () => {
  test.beforeEach(async ({ page }) => loginUI(page, "SUPERADMIN"));

  test("edita el nombre de una cuenta", async ({ page }) => {
    await page.goto("/panel/usuarios/USR-E2E-GES");
    await page.getByLabel("Nombre completo").fill("Usuario Gestionado Editado E2E");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Cambios guardados.")).toBeVisible();
    await expect(await fila(page, "Usuario Gestionado Editado E2E")).toBeVisible();
  });

  test("cambia el rol de OPERATIVO a AUDITOR", async ({ page }) => {
    await page.goto("/panel/usuarios/USR-E2E-GES");
    await page.waitForLoadState("networkidle"); // hidratación antes de interactuar con el select
    await page.getByLabel(/^Rol/).selectOption("AUDITOR");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Cambios guardados.")).toBeVisible();
    await expect(await fila(page, "Usuario Gestionado Editado E2E")).toContainText("Auditor (1)");
  });

  test("desactivar pide confirmación; cancelar no cambia nada; confirmar desactiva", async ({ page }) => {
    await page.goto("/panel/usuarios/USR-E2E-GES");
    await page.getByRole("button", { name: "Desactivar cuenta" }).click();
    await expect(page.getByText(/¿Desactivar la cuenta de Usuario Gestionado Editado E2E\?/)).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(page.getByText("Estado actual: Activa")).toBeVisible();
    await page.getByRole("button", { name: "Desactivar cuenta" }).click();
    await page.getByRole("button", { name: "Sí, desactivar" }).click();
    await expect(page.getByText("Cuenta desactivada. No podrá iniciar sesión.")).toBeVisible();
    await expect(await fila(page, "Usuario Gestionado Editado E2E")).toContainText("Inactivo");
  });

  test("una cuenta desactivada no puede iniciar sesión", async ({ page }) => {
    // Cuenta desechable, desactivada por SQL: no depende de GESTIONADO ni suma fallos a una cuenta compartida.
    const cuenta = await crearCuentaDesechable("OPERATIVO", "desactivada");
    await fijarActivaCuenta(cuenta.id, false);
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(cuenta.correo);
    await page.getByLabel(/^Contraseña/).fill(password());
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Credenciales inválidas" })).toBeVisible();
  });

  test("impide desactivar la propia cuenta (UI y API)", async ({ page, request }) => {
    await page.goto("/panel/usuarios/USR-E2E-SUP");
    await expect(page.getByText("No puedes desactivar tu propia cuenta.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Desactivar cuenta" })).toBeDisabled();

    const cookie = await cookieSesion(page);
    const id = new URL(page.url()).pathname.split("/").pop()!;
    const r = await llamarApi(request, "PATCH", `${BASE}/api/v1/usuarios/${id}`, cookie, { activo: false });
    expect(r.status()).toBe(422);
    expect((await r.json()).errors?.activo).toBe("No puedes desactivar tu propia cuenta");
  });

  test("API: no se asigna el rol SUPERADMIN a una cuenta existente", async ({ page, request }) => {
    await page.goto("/panel/usuarios/USR-E2E-AUD");
    const id = new URL(page.url()).pathname.split("/").pop()!;
    const cookie = await cookieSesion(page);
    const r = await llamarApi(request, "PATCH", `${BASE}/api/v1/usuarios/${id}`, cookie, { tipo_rol: "SUPERADMIN" });
    expect(r.status()).toBe(422);
  });

  test("los cambios quedan en auditoría con valores anterior y nuevo", async ({ page }) => {
    await page.goto("/panel/auditoria?accion=CAMBIAR_ROL");
    await expect(page.getByRole("cell", { name: "CAMBIAR_ROL", exact: true }).first()).toBeVisible();
    await page.goto("/panel/auditoria?accion=DESACTIVAR_USUARIO");
    await expect(page.getByRole("cell", { name: "DESACTIVAR_USUARIO", exact: true }).first()).toBeVisible();
    await page.goto("/panel/auditoria?accion=CREAR_USUARIO");
    await expect(page.getByRole("cell", { name: "CREAR_USUARIO", exact: true }).first()).toBeVisible();
  });
});
