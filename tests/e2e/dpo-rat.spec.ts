// RAT con el rol DPO (mismos permisos que SUPERADMIN): navegación y bandeja, alta por el formulario con los campos
// obligatorios de borrador, edición, cambio de estado, evaluación y plan de mitigación en la ficha. Compara lo visible
// con SUPERADMIN y comprueba que OPERATIVO no accede a RAT.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { contextoConRol, cookieSesion, llamarApi, loginUI } from "./helpers";

const ACTIVIDAD = "Envío de estado de cuenta";
const limpiar = (s: string) => s.replace(/\s+/g, " ").trim();
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Fecha YYYY-MM-DD a `dias` de hoy (valor de un input type="date").
const fecha = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);

// Campo del formulario RAT por su etiqueta visible, p. ej. "Proceso · obligatorio". Anclada: "Finalidad" no debe casar con "Finalidad específica".
const campoRat = (form: Locator, etiqueta: string) => form.getByLabel(new RegExp(`^${escapar(etiqueta)} · `));
// El único formulario que contiene la navegación de pasos (el de cerrar sesión de la barra lateral no).
const formularioRat = (page: Page) => page.locator("form").filter({ has: page.getByRole("navigation", { name: "Pasos del registro" }) });

// Abre una página y espera a que termine de hidratarse: los formularios son de cliente.
async function abrir(page: Page, ruta: string) {
  await page.goto(ruta);
  await page.waitForLoadState("networkidle");
}

// Espera el dato guardado en la ficha sin recargar: si el refresco de la app no lo muestra, el test falla.
async function verActualizado(visible: Locator, que: string) {
  await expect(visible, que).toBeVisible({ timeout: 10_000 });
}

// Lo que el usuario ve en la pantalla: menú lateral, enlaces y botones de <main>.
async function vista(page: Page, ruta: string) {
  await page.goto(ruta);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const main = page.getByRole("main");
  return {
    menu: (await page.getByRole("complementary").getByRole("link").allInnerTexts()).map(limpiar),
    enlaces: (await main.getByRole("link").allInnerTexts()).map(limpiar),
    botones: (await main.getByRole("button").allInnerTexts()).map(limpiar),
  };
}

test.describe.serial("DPO · Registro de tratamientos (RAT)", () => {
  // Cada test abre su propio contexto; el RAT se crea en el segundo y lo usan los siguientes (orden serial).
  let ratId = "";
  test.beforeEach(async ({ page }) => loginUI(page, "DPO"));

  test("ve el RAT en la navegación y en la bandeja", async ({ page }) => {
    await page.getByRole("complementary").getByRole("link", { name: "Registro de tratamientos" }).click();
    await expect(page).toHaveURL(/\/panel\/rat$/);
    await expect(page.getByRole("heading", { level: 1, name: "Registro de tratamientos (RAT)" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tratamientos registrados" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Nuevo RAT/ })).toBeVisible();
  });

  test("crea un RAT por el formulario con solo los campos obligatorios de borrador", async ({ page }) => {
    await abrir(page, "/panel/rat");
    await page.getByRole("link", { name: /Nuevo RAT/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Nuevo RAT" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    const form = formularioRat(page);
    const siguiente = page.getByRole("button", { name: "Siguiente", exact: true });

    // Paso 1 · Actividad
    await campoRat(form, "Proceso").fill("Gestión comercial");
    await campoRat(form, "Actividad de tratamiento").fill(ACTIVIDAD);
    await campoRat(form, "Descripción").fill("Envío mensual del estado de cuenta a clientes por correo electrónico.");
    await campoRat(form, "Área propietaria").fill("Área comercial E2E");
    await campoRat(form, "Responsable interno").fill("Jefe de Cobranza");
    await siguiente.click();

    // Paso 2 · Finalidad y licitud. F03 + T01 + D01 (dato no sensible) tienen base sugerida; sin ella el alta falla.
    await campoRat(form, "Finalidad").selectOption({ label: "Gestión de clientes y contratos" });
    await campoRat(form, "Finalidad específica").fill("Enviar el estado de cuenta a los clientes");
    await campoRat(form, "Categoría de titulares").selectOption({ label: "Clientes" });
    await campoRat(form, "Categoría de dato más sensible").selectOption({ label: "Identificación (nombre, RUT, firma)" });
    await siguiente.click();

    // Paso 3 · Datos y origen
    await campoRat(form, "Origen de los datos").selectOption({ label: "Titular directamente" });
    await campoRat(form, "Cómo se obtienen").fill("Formulario de contratación");
    await campoRat(form, "Operaciones realizadas").fill("Recolección, registro, consulta y comunicación");
    await campoRat(form, "Sistemas, aplicaciones y soportes").fill("Sistema de facturación");
    await siguiente.click();

    // Paso 4 · Terceros y conservación
    await campoRat(form, "¿Intervienen encargados o destinatarios?").selectOption({ label: "No" });
    await campoRat(form, "¿Transferencia internacional?").selectOption({ label: "No" });
    await campoRat(form, "Plazo de conservación").fill("5 años desde el término del contrato");
    await campoRat(form, "Fundamento del plazo y forma de eliminación").fill("Plazo legal tributario; eliminación automática al vencer");
    await siguiente.click();

    // Paso 5 · Seguridad, información y control
    await campoRat(form, "Medidas de seguridad").fill("Control de acceso por roles y cifrado en tránsito");
    await campoRat(form, "Evidencia de seguridad").fill("Política de seguridad, versión 1.0");
    await campoRat(form, "Medio de información al titular").selectOption({ label: "Aviso de privacidad web" });
    await campoRat(form, "Canal para ejercer derechos").fill("privacidad@test.local");
    await page.getByRole("button", { name: "Crear tratamiento", exact: true }).click();

    await page.waitForURL(/\/panel\/rat\/RAT-\d+$/, { timeout: 20_000 });
    ratId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
    expect(ratId).toMatch(/^RAT-\d+$/);
    await expect(page.getByRole("heading", { level: 1, name: ACTIVIDAD })).toBeVisible();
    await expect(page.getByText("Borrador", { exact: true })).toBeVisible();
  });

  test("edita el RAT y los cambios persisten tras recargar", async ({ page }) => {
    await abrir(page, `/panel/rat/${ratId}`);
    await campoRat(formularioRat(page), "Proceso").fill("Gestión comercial y cobranza");
    await page.getByRole("button", { name: /Finalidad y licitud/ }).click();
    await campoRat(formularioRat(page), "Fundamento legal").fill("Art. 13 c): ejecución del contrato con el cliente");
    await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Cambios guardados" })).toBeVisible();

    await abrir(page, `/panel/rat/${ratId}`);
    await expect(campoRat(formularioRat(page), "Proceso")).toHaveValue("Gestión comercial y cobranza");
    await page.getByRole("button", { name: /Finalidad y licitud/ }).click();
    await expect(campoRat(formularioRat(page), "Fundamento legal")).toHaveValue("Art. 13 c): ejecución del contrato con el cliente");
  });

  test("cambia el estado: envía a revisión y devuelve a borrador con motivo", async ({ page }) => {
    await abrir(page, `/panel/rat/${ratId}`);
    await page.getByRole("button", { name: "Enviar a revisión", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Estado actualizado" })).toBeVisible();
    await verActualizado(page.getByText("En revisión", { exact: true }), "estado En revisión");

    // Devolver a borrador exige motivo: sin él, el servidor lo rechaza y el formulario lo marca.
    await page.getByRole("button", { name: "Devolver a borrador", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "exige motivo" })).toBeVisible();
    await expect(page.getByLabel(/^Motivo/)).toHaveAttribute("aria-invalid", "true");

    await page.getByLabel(/^Motivo/).fill("Faltan evidencias de la licitud");
    await page.getByRole("button", { name: "Devolver a borrador", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Estado actualizado" })).toBeVisible();
    await verActualizado(page.getByText("Borrador", { exact: true }), "estado Borrador");
  });

  test("la ficha muestra la evaluación de riesgo y el plan de mitigación", async ({ page }) => {
    await abrir(page, `/panel/rat/${ratId}`);
    const evaluacion = page.getByRole("region", { name: "Evaluación de riesgo" });
    const plan = page.getByRole("region", { name: "Plan de mitigación" });
    await expect(evaluacion.getByText("Este tratamiento aún no tiene evaluación de riesgo.")).toBeVisible();
    await expect(plan.getByText("Sin acciones de mitigación.")).toBeVisible();
    await expect(plan.getByText("Registra primero la evaluación de riesgo")).toBeVisible();
  });

  test("registra una evaluación de riesgo y una acción de mitigación", async ({ page }) => {
    await abrir(page, `/panel/rat/${ratId}`);
    const evaluacion = page.getByRole("region", { name: "Evaluación de riesgo" });
    const celda = evaluacion.getByRole("button", { name: "Probabilidad Medio, impacto Alto: nivel Alto", exact: true });
    await celda.click();
    await expect(celda).toHaveAttribute("aria-pressed", "true");
    await evaluacion.getByLabel("Descripción del control 1").fill("Cifrado de la base de datos y control de acceso");
    await evaluacion.getByRole("button", { name: "Registrar evaluación", exact: true }).click();
    await expect(evaluacion.getByRole("status").filter({ hasText: "Evaluación registrada" })).toBeVisible();
    await verActualizado(evaluacion.getByText("Vigente", { exact: true }), "evaluación de riesgo");
    await expect(evaluacion.getByRole("cell", { name: "Cifrado de la base de datos y control de acceso" })).toBeVisible();

    const plan = page.getByRole("region", { name: "Plan de mitigación" });
    await plan.getByLabel("Descripción obligatorio", { exact: true }).fill("Revisar cláusulas con encargados de cobranza");
    await plan.getByLabel("Responsable obligatorio", { exact: true }).fill("Responsable de cumplimiento");
    await plan.getByLabel("Fecha de inicio obligatorio", { exact: true }).fill(fecha(1));
    await plan.getByLabel("Fecha de término obligatorio", { exact: true }).fill(fecha(60));
    await plan.getByRole("button", { name: "Añadir acción", exact: true }).click();
    await expect(plan.getByRole("status").filter({ hasText: "Acción registrada" })).toBeVisible();
    await verActualizado(plan.getByRole("cell", { name: "Revisar cláusulas con encargados de cobranza" }), "acción de mitigación");
  });

  test("la API de RAT responde 200 al DPO y lista el RAT creado (listado y evaluaciones)", async ({ page, request }) => {
    const cookie = await cookieSesion(page);
    const listado = await llamarApi(request, "GET", "/api/v1/rat", cookie);
    expect(listado.status()).toBe(200);
    const lista = (await listado.json()) as { tratamiento_id: string }[];
    expect(lista.map((r) => r.tratamiento_id)).toContain(ratId);
    expect((await llamarApi(request, "GET", `/api/v1/rat/${ratId}/evaluaciones`, cookie)).status()).toBe(200);
  });

  test("muestra el mismo menú, bandeja, formulario y ficha que el Superadministrador", async ({ page, browser, baseURL }) => {
    const rutas = ["/panel/rat", "/panel/rat/nuevo", `/panel/rat/${ratId}`];
    const delDpo: Awaited<ReturnType<typeof vista>>[] = [];
    for (const ruta of rutas) delDpo.push(await vista(page, ruta));
    // Sin estas comprobaciones, pantallas vacías darían igualdad trivial.
    expect(delDpo[0].menu).toContain("Registro de tratamientos");
    expect(delDpo[0].enlaces).toContain("Nuevo RAT");
    expect(delDpo[1].botones).toContain("Crear tratamiento");
    expect(delDpo[2].botones).toEqual(expect.arrayContaining(["Guardar cambios", "Enviar a revisión", "Registrar nueva evaluación", "Añadir acción"]));

    const { ctx, page: superadmin } = await contextoConRol(browser, "SUPERADMIN", baseURL!);
    try {
      for (const [i, ruta] of rutas.entries()) {
        expect(await vista(superadmin, ruta), ruta).toEqual(delDpo[i]);
      }
    } finally {
      await ctx.close();
    }
  });
});

test.describe("OPERATIVO · sin acceso a RAT", () => {
  test.beforeEach(async ({ page }) => loginUI(page, "OPERATIVO"));

  test("RAT no aparece en la navegación", async ({ page }) => {
    await expect(page.getByRole("complementary").getByRole("link", { name: "Registro de tratamientos" })).toHaveCount(0);
  });

  test("la bandeja, el alta y la ficha de RAT muestran Acceso denegado sin datos", async ({ page }) => {
    for (const ruta of ["/panel/rat", "/panel/rat/nuevo", "/panel/rat/RAT-001"]) {
      await page.goto(ruta);
      await expect(page.getByRole("heading", { name: "Acceso denegado" }), ruta).toBeVisible();
      await expect(page.getByText("Tratamientos registrados")).toHaveCount(0);
    }
  });

  test("la API de RAT responde 403 a OPERATIVO (listado, alta y cambio de estado)", async ({ page, request }) => {
    const cookie = await cookieSesion(page);
    expect((await llamarApi(request, "GET", "/api/v1/rat", cookie)).status()).toBe(403);
    expect((await llamarApi(request, "POST", "/api/v1/rat", cookie, {})).status()).toBe(403);
    expect((await llamarApi(request, "PATCH", "/api/v1/rat/RAT-001/estado", cookie, { a: "En revisión (sin validar)" })).status()).toBe(403);
  });
});
