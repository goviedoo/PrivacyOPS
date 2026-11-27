// HU-34 · auditoría para el DPO, por la UI de /panel/auditoria.
// Parte 1: el DPO accede y filtra igual que el SUPERADMIN; AUDITOR también consulta; OPERATIVO no accede.
// Parte 2: asignar, reasignar, quitar y desactivar responsables ARCO+ queda auditado y se filtra por la UI.
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { contextoConRol, crearCuentaDesechable, llamarApi, loginUI, type CuentaDesechable } from "./helpers";

// Celda de una fila de auditoría por el nombre de su columna (data-label de la tabla).
const celda = (fila: Locator, columnaNombre: string) => fila.locator(`td[data-label="${columnaNombre}"]`);

// Filas principales del registro (cada una va seguida de una fila de detalle plegable, que no se cuenta).
const filas = (page: Page) => page.locator("tbody tr.fila-expandible");

// Filas de una solicitud ARCO+ (el ID va bajo la etiqueta de módulo, coincidencia exacta).
function filaDeSolicitud(page: Page, solicitudId: string): Locator {
  return filas(page).filter({ has: page.locator('td[data-label="Módulo"]').getByText(solicitudId, { exact: true }) });
}

// Valores de una columna en todas las filas de la página.
const columna = (page: Page, columnaNombre: string) => page.locator(`tbody td[data-label="${columnaNombre}"]`).allInnerTexts();
// Etiqueta corta de módulo de cada fila (textContent: innerText aplicaría el text-transform a mayúsculas).
// Etiqueta corta de módulo de cada fila (textContent: innerText aplicaría el text-transform a mayúsculas) de la página (la tabla viene renderizada desde el servidor).
const modulos = (page: Page) => page.locator('tbody td[data-label="Módulo"] .dato-doble > :first-child').allTextContents();

async function filtrar(page: Page) {
  await page.getByRole("button", { name: "Filtrar", exact: true }).click();
}

// Filtra por acción (prefijo) desde el formulario de la auditoría, como lo haría el DPO.
async function filtrarPorAccion(page: Page, accion: string) {
  await page.goto("/panel/auditoria");
  await page.getByLabel("Acción (empieza por)", { exact: true }).fill(accion);
  await filtrar(page);
  await expect(page).toHaveURL(new RegExp(`accion=${accion}`));
}

// DPO asigna el responsable de una solicitud desde su detalle (null = quitarlo) y espera la confirmación en pantalla.
// Si ya está en el detalle (2.ª asignación del mismo test), actúa sobre la vista en vivo, sin recargar.
async function asignarPorUI(page: Page, solicitudId: string, operativo: string | null) {
  if (!page.url().includes(`/panel/arco/${solicitudId}`)) {
    await page.goto(`/panel/arco/${solicitudId}`);
    await page.waitForLoadState("networkidle"); // hidratado: el select y el botón deben estar enlazados a React
  }
  await page.getByLabel("Responsable", { exact: true }).selectOption({ label: operativo ?? "Sin responsable" });
  await page.locator("form.acciones-arco").getByRole("button", { name: "Asignar", exact: true }).click();
  await expect(page.locator(".bloque-estado")).toContainText(operativo ? `Responsable asignado: ${operativo}` : "Sin responsable asignado");
}

// Solicitud nueva por el formulario público (HU-02) con el titular de datos-arco.sql. Los tests que cuentan registros de
// asignación usan la suya: las de datos-arco.sql que también usan otros specs traerían filas ajenas.
async function crearSolicitudArco(request: APIRequestContext): Promise<string> {
  const r = await llamarApi(request, "POST", "/api/v1/arco", undefined, {
    rut: "12345678-5", nombre_completo: "Titular E2E", correo_titular: "titular.e2e@test.local",
    soli_tipo: "Acceso", descripcion: "Solicitud E2E de auditoría de responsables", politica_aceptada: true,
  });
  expect(r.status(), await r.text()).toBe(201);
  return (await r.json()).solicitud_arco_id;
}

// DPO desactiva una cuenta desde /panel/usuarios/<id>, con confirmación.
async function desactivarPorUI(page: Page, usuarioId: string) {
  await page.goto(`/panel/usuarios/${usuarioId}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Desactivar cuenta" }).click();
  await page.getByRole("button", { name: "Sí, desactivar" }).click();
  await expect(page.getByText("Cuenta desactivada. No podrá iniciar sesión.")).toBeVisible();
}

test.describe("HU-34 · auditoría para el DPO: acceso y filtros", () => {
  test("el DPO ve Auditoría en la navegación y consulta el registro con sus columnas y filtros", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.getByRole("navigation").getByRole("link", { name: "Auditoría", exact: true }).click();
    await expect(page).toHaveURL(/\/panel\/auditoria$/);
    await expect(page.getByRole("heading", { level: 1, name: "Auditoría" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Acceso denegado" })).toHaveCount(0);
    for (const h of ["Fecha y hora", "Usuario", "Acción", "Módulo", "Resultado"]) {
      await expect(page.getByRole("columnheader", { name: h, exact: true })).toBeVisible();
    }
    for (const f of ["Usuario", "Módulo", "Acción (empieza por)", "Desde", "Hasta", "Orden"]) {
      await expect(page.getByLabel(f, { exact: true })).toBeVisible();
    }
  });

  test("el DPO ofrece los mismos módulos y usuarios en el filtro que el SUPERADMIN", async ({ browser, baseURL }) => {
    const opciones = async (rol: "SUPERADMIN" | "DPO") => {
      const { ctx, page } = await contextoConRol(browser, rol, baseURL!);
      try {
        await page.goto("/panel/auditoria");
        return {
          modulos: await page.getByLabel("Módulo", { exact: true }).locator("option").allInnerTexts(),
          usuarios: await page.getByLabel("Usuario", { exact: true }).locator("option").allInnerTexts(),
        };
      } finally {
        await ctx.close();
      }
    };
    const superadmin = await opciones("SUPERADMIN");
    expect(superadmin.modulos).toContain("Solicitudes ARCO+");
    expect(await opciones("DPO")).toEqual(superadmin);
  });

  test("filtro por módulo: solo muestra registros de la entidad elegida", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.goto("/panel/auditoria");
    await page.getByLabel("Módulo", { exact: true }).selectOption({ label: "Cuentas y roles" });
    await filtrar(page);
    await expect(page).toHaveURL(/modulo=cuentas/);
    const entidades = await modulos(page);
    expect(entidades.length).toBeGreaterThan(0);
    expect(new Set(entidades)).toEqual(new Set(["Cuentas"]));
  });

  test("filtro por acción: solo muestra las acciones que empiezan por el texto", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.goto("/panel/auditoria");
    await page.getByLabel("Acción (empieza por)", { exact: true }).fill("INICIO_SESION");
    await filtrar(page);
    await expect(page).toHaveURL(/accion=INICIO_SESION/);
    const codigos = await page.locator('tbody td[data-label="Acción"] code').allInnerTexts();
    expect(codigos.length).toBeGreaterThan(0);
    expect(new Set(codigos)).toEqual(new Set(["INICIO_SESION"]));
  });

  test("filtro por usuario: muestra las acciones del DPO con su nombre", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.goto("/panel/auditoria");
    await page.getByLabel("Usuario", { exact: true }).selectOption({ label: "DPO E2E" });
    await filtrar(page);
    await expect(page).toHaveURL(/usuario_id=USR-E2E-DPO/);
    await expect(page.getByLabel("Usuario", { exact: true })).toHaveValue("USR-E2E-DPO");
    const usuarios = await columna(page, "Usuario");
    expect(usuarios.length).toBeGreaterThan(0);
    expect(new Set(usuarios)).toEqual(new Set(["DPO E2E"]));
  });

  test("filtro por fechas: Desde y Hasta incluyen el día completo en Santiago", async ({ page }) => {
    await loginUI(page, "DPO");
    const fecha = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" });
    const hoy = fecha.format(new Date());
    const ayer = fecha.format(new Date(Date.now() - 24 * 60 * 60 * 1000));
    await page.goto("/panel/auditoria");
    await page.getByLabel("Desde", { exact: true }).fill(hoy);
    await page.getByLabel("Hasta", { exact: true }).fill(hoy);
    await filtrar(page);
    // El inicio de sesión del DPO de hace un momento cae dentro del día de hoy.
    await expect(page.getByRole("cell", { name: "DPO E2E", exact: true }).first()).toBeVisible();

    // Hasta ayer: el registro de hoy queda fuera.
    await page.goto(`/panel/auditoria?desde=2000-01-01&hasta=${ayer}`);
    await expect(page.getByText("No hay registros que coincidan con los filtros.")).toBeVisible();

    // Rango en el futuro: sin resultados.
    await page.goto("/panel/auditoria?desde=2099-01-01");
    await expect(page.getByText("No hay registros que coincidan con los filtros.")).toBeVisible();
  });

  test("AUDITOR también consulta el registro y filtra por ID de usuario", async ({ page }) => {
    await loginUI(page, "AUDITOR");
    await page.goto("/panel/auditoria");
    await expect(page.getByRole("heading", { level: 1, name: "Auditoría" })).toBeVisible();
    // Sin permiso sobre cuentas, el filtro de usuario es un campo de ID en lugar de un selector.
    await page.getByLabel("ID de usuario", { exact: true }).fill("USR-E2E-AUD");
    await filtrar(page);
    await expect(page).toHaveURL(/usuario_id=USR-E2E-AUD/);
    const usuarios = await columna(page, "Usuario");
    expect(usuarios.length).toBeGreaterThan(0);
    expect(new Set(usuarios)).toEqual(new Set(["Auditor E2E"]));
  });

  test("negativo: OPERATIVO no ve Auditoría en la navegación y su acceso queda denegado", async ({ page }) => {
    await loginUI(page, "OPERATIVO");
    await expect(page.getByRole("navigation").getByRole("link", { name: "Auditoría", exact: true })).toHaveCount(0);
    await page.goto("/panel/auditoria");
    await expect(page.getByRole("heading", { name: "Acceso denegado" })).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
  });
});

test.describe("HU-34 · asignación de responsables ARCO+ en la auditoría", () => {
  test("asignar desde el detalle registra 'Responsable ARCO+ asignado' con el operativo y el DPO como autor", async ({ browser, baseURL, request }) => {
    const solicitudId = await crearSolicitudArco(request);
    const { ctx, page } = await contextoConRol(browser, "DPO", baseURL!);
    try {
      await asignarPorUI(page, solicitudId, "Operativo E2E");
      await filtrarPorAccion(page, "ASIGNAR_RESPONSABLE");
      const fila = filaDeSolicitud(page, solicitudId);
      await expect(fila).toHaveCount(1);
      await expect(celda(fila, "Usuario")).toHaveText("DPO E2E");
      await expect(celda(fila, "Acción")).toContainText("Responsable ARCO+ asignado");
      await expect(celda(fila, "Acción")).toContainText("Operativo asignado: Operativo E2E");
      await expect(celda(fila, "Acción")).not.toContainText("Operativo anterior");
      await expect(celda(fila, "Acción").locator("code")).toHaveText("ASIGNAR_RESPONSABLE");
      await expect(celda(fila, "Módulo")).toContainText("ARCO+");
      await expect(celda(fila, "Resultado")).toContainText("Éxito");
    } finally {
      await ctx.close();
    }
  });

  test("reasignar registra el operativo nuevo y el 'Operativo anterior'", async ({ browser, baseURL, request }) => {
    const solicitudId = await crearSolicitudArco(request);
    const { ctx, page } = await contextoConRol(browser, "DPO", baseURL!);
    try {
      await asignarPorUI(page, solicitudId, "Operativo E2E");
      await asignarPorUI(page, solicitudId, "Operativo Dos E2E");
      await filtrarPorAccion(page, "ASIGNAR_RESPONSABLE");
      const reasignacion = filaDeSolicitud(page, solicitudId).filter({ hasText: "Operativo anterior: Operativo E2E" });
      await expect(reasignacion).toHaveCount(1);
      await expect(celda(reasignacion, "Usuario")).toHaveText("DPO E2E");
      await expect(celda(reasignacion, "Acción")).toContainText("Operativo asignado: Operativo Dos E2E");
      const primera = filaDeSolicitud(page, solicitudId).filter({ hasText: "Operativo asignado: Operativo E2E" });
      await expect(primera).toHaveCount(1);
      await expect(celda(primera, "Acción")).not.toContainText("Operativo anterior");
    } finally {
      await ctx.close();
    }
  });

  test("quitar el responsable registra 'Responsable ARCO+ quitado' con el operativo anterior", async ({ browser, baseURL, request }) => {
    const solicitudId = await crearSolicitudArco(request);
    const { ctx, page } = await contextoConRol(browser, "DPO", baseURL!);
    try {
      await asignarPorUI(page, solicitudId, "Operativo E2E");
      await asignarPorUI(page, solicitudId, null);
      await filtrarPorAccion(page, "QUITAR_RESPONSABLE");
      const fila = filaDeSolicitud(page, solicitudId);
      await expect(fila).toHaveCount(1);
      await expect(celda(fila, "Usuario")).toHaveText("DPO E2E");
      await expect(celda(fila, "Acción")).toContainText("Responsable ARCO+ quitado");
      await expect(celda(fila, "Acción")).toContainText("Operativo anterior: Operativo E2E");
      await expect(celda(fila, "Acción")).not.toContainText("Operativo asignado");
      await expect(celda(fila, "Acción").locator("code")).toHaveText("QUITAR_RESPONSABLE");
    } finally {
      await ctx.close();
    }
  });

  test("el filtro de módulo 'Solicitudes ARCO+' muestra las asignaciones y los quitados", async ({ browser, baseURL, request }) => {
    const solicitudId = await crearSolicitudArco(request);
    const { ctx, page } = await contextoConRol(browser, "DPO", baseURL!);
    try {
      await asignarPorUI(page, solicitudId, "Operativo E2E");
      await asignarPorUI(page, solicitudId, null);
      await page.goto("/panel/auditoria");
      await page.getByLabel("Módulo", { exact: true }).selectOption({ label: "Solicitudes ARCO+" });
      await filtrar(page);
      await expect(page).toHaveURL(/modulo=arco/);
      const entidades = await modulos(page);
      expect(entidades.length).toBeGreaterThan(0);
      expect(new Set(entidades)).toEqual(new Set(["ARCO+"]));
      const solicitud = filaDeSolicitud(page, solicitudId);
      await expect(solicitud.filter({ hasText: "Responsable ARCO+ asignado" })).toHaveCount(1);
      await expect(solicitud.filter({ hasText: "Responsable ARCO+ quitado" })).toHaveCount(1);
    } finally {
      await ctx.close();
    }
  });

  test("filtrar por un operativo muestra sus acciones y las asignaciones en que fue el responsable", async ({ browser, baseURL }) => {
    // El operativo inicia sesión (acción propia) y el DPO lo asigna a una solicitud.
    const operativo = await contextoConRol(browser, "OPERATIVO", baseURL!);
    await operativo.ctx.close();
    const { ctx, page } = await contextoConRol(browser, "DPO", baseURL!);
    try {
      await asignarPorUI(page, "SOL-E2E-VENCIDA", "Operativo E2E");
      await page.goto("/panel/auditoria");
      await page.getByLabel("Usuario", { exact: true }).selectOption({ label: "Operativo E2E" });
      await filtrar(page);
      await expect(page).toHaveURL(/usuario_id=USR-E2E-OPE/);
      // Sus propias acciones (inicio de sesión)...
      const propias = filas(page).filter({ has: page.getByRole("cell", { name: "Operativo E2E", exact: true }) });
      await expect(propias.filter({ hasText: "INICIO_SESION" }).first()).toBeVisible();
      // ...y la asignación que recibió, registrada con el DPO como autor.
      const asignacion = filaDeSolicitud(page, "SOL-E2E-VENCIDA");
      await expect(asignacion).toHaveCount(1);
      await expect(celda(asignacion, "Usuario")).toHaveText("DPO E2E");
      // Ninguna fila sin relación: cada una es del operativo o lo menciona como responsable.
      await expect(filas(page).filter({ hasNot: page.getByText("Operativo E2E") })).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test("desactivar al responsable quita su asignación y queda como 'Responsable ARCO+ quitado'", async ({ browser, baseURL }) => {
    const operativo: CuentaDesechable = await crearCuentaDesechable("OPERATIVO", "resp-baja");
    const { ctx, page } = await contextoConRol(browser, "DPO", baseURL!);
    try {
      await asignarPorUI(page, "SOL-E2E-DESACT", operativo.nombre);
      await desactivarPorUI(page, operativo.id);

      await page.goto("/panel/arco/SOL-E2E-DESACT");
      await expect(page.locator(".bloque-estado")).toContainText("Sin responsable asignado");

      await filtrarPorAccion(page, "QUITAR_RESPONSABLE");
      const fila = filaDeSolicitud(page, "SOL-E2E-DESACT");
      await expect(fila).toHaveCount(1);
      await expect(celda(fila, "Usuario")).toHaveText("DPO E2E");
      await expect(celda(fila, "Acción")).toContainText("Responsable ARCO+ quitado");
      await expect(celda(fila, "Acción")).toContainText(`Operativo anterior: ${operativo.nombre}`);

      // Filtrar por la cuenta desactivada: solo su asignación y su quitado.
      await page.goto("/panel/auditoria");
      await page.getByLabel("Usuario", { exact: true }).selectOption({ label: operativo.nombre });
      await filtrar(page);
      await expect(filas(page)).toHaveCount(2);
      await expect(filaDeSolicitud(page, "SOL-E2E-DESACT").filter({ hasText: "Responsable ARCO+ asignado" })).toHaveCount(1);
      await expect(filaDeSolicitud(page, "SOL-E2E-DESACT").filter({ hasText: "Responsable ARCO+ quitado" })).toHaveCount(1);
    } finally {
      await ctx.close();
    }
  });
});
