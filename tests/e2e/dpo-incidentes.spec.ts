// HU-24 a HU-27 con el rol DPO: menú y listado, alta por formulario, evaluación previa y evaluación, cierre y reapertura.
// El DPO tiene la misma matriz que el Superadministrador (matriz.ts): en cada estado se comparan sus acciones con las de SUPERADMIN.
// Los formularios llegan vacíos (sin NEXT_PUBLIC_DEMO): cada test rellena todos sus campos obligatorios.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { contextoConRol, cookieSesion, llamarApi } from "./helpers";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";

// Estado actual según la cadena de estados del detalle (el paso con aria-current="step").
const estadoActual = (page: Page) => page.getByRole("list", { name: "Avance del incidente" }).locator('[aria-current="step"] strong');

// Acciones que pueden verse en el listado o en el detalle (botones, enlaces y títulos de formulario).
const ACCIONES = ["Nuevo incidente", "Iniciar evaluación", "Registrar evaluación", "Registrar nueva evaluación", "Guardar evaluación", "Cerrar incidente", "Reabrir incidente"];

// Solo cuando la página ya muestra el contenido esperado: isVisible no espera.
async function accionesVisibles(page: Page): Promise<string[]> {
  const visibles: string[] = [];
  for (const nombre of ACCIONES) {
    const control = page
      .getByRole("button", { name: nombre, exact: true })
      .or(page.getByRole("link", { name: nombre, exact: true }))
      .or(page.getByRole("heading", { name: nombre, exact: true }));
    if (await control.first().isVisible()) visibles.push(nombre);
  }
  return visibles;
}

// Mismo incidente y mismo estado: el DPO ve exactamente las acciones esperadas, y el Superadministrador las mismas.
async function comparar(dpo: Page, sup: Page, id: string, estado: string, acciones: string[]) {
  await expect(estadoActual(dpo)).toHaveText(estado);
  expect(await accionesVisibles(dpo)).toEqual(acciones);
  await sup.goto(`/panel/incidentes/${id}`);
  await expect(estadoActual(sup)).toHaveText(estado);
  expect(await accionesVisibles(sup)).toEqual(acciones);
}

// React adopta el HTML del servidor de forma asíncrona. Antes de eso los campos no son controlados y lo escrito se pierde.
async function esperarHidratacion(page: Page) {
  await page.waitForFunction(() => {
    const el = document.querySelector("main button, main input, main select, main textarea");
    return !!el && Object.keys(el).some((k) => k.startsWith("__reactProps$"));
  });
}

// Pulsa una acción de estado y espera la respuesta del servidor. El estado nuevo lo comprueban las aserciones, sin recargar.
async function pulsarAccion(page: Page, boton: string) {
  const respuesta = page.waitForResponse((r) => r.request().method() !== "GET" && r.url().includes("/api/v1/incidentes/"));
  await page.getByRole("button", { name: boton }).click();
  expect((await respuesta).ok()).toBe(true);
}

// Fecha de detección en hora local, dos horas antes de ahora (nunca futura), con el formato de datetime-local.
function fechaDeteccion(): string {
  return new Date(Date.now() - 2 * 3_600_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

// Vacía el alta por si llega precargada (NEXT_PUBLIC_DEMO=1), para probar la validación.
async function vaciarAlta(page: Page) {
  await esperarHidratacion(page);
  await page.getByLabel("Fecha y hora de detección").fill("");
  for (const etiqueta of ["Tipo o naturaleza de la vulneración", "Origen", "Sistemas o componentes afectados", "Alcance y volumen estimado", "Punto de contacto", "Descripción", "Consecuencias estimadas", "Medidas inmediatas adoptadas"]) {
    await page.getByLabel(etiqueta).fill("");
  }
}

// Rellena y envía el alta (la página ya es /panel/incidentes/nuevo). Devuelve el ID creado.
async function enviarIncidente(page: Page, tipo: string): Promise<string> {
  await esperarHidratacion(page);
  await page.getByLabel("Fecha y hora de detección").fill(fechaDeteccion());
  await page.getByLabel("Tipo o naturaleza de la vulneración").fill(tipo);
  await page.getByLabel("Origen").fill("Externo");
  await page.getByLabel("Sistemas o componentes afectados").fill("Registro de clientes");
  await page.getByLabel("Alcance y volumen estimado").fill("1.200 registros");
  await page.getByLabel("Punto de contacto").fill("Equipo de seguridad");
  await page.getByLabel("Descripción").fill("Acceso no autorizado detectado en el registro de clientes.");
  await page.getByLabel("Consecuencias estimadas").fill("Exposición de datos de contacto.");
  await page.getByLabel("Medidas inmediatas adoptadas").fill("Se bloquearon las credenciales comprometidas.");
  await page.getByRole("button", { name: "Registrar incidente" }).click();
  await expect(page).toHaveURL(/\/panel\/incidentes\/INC-\d+$/);
  return page.url().split("/").pop()!;
}

// Alta completa desde el listado: "Nuevo incidente" → formulario → ID del incidente creado.
async function registrarIncidente(page: Page, tipo: string): Promise<string> {
  await page.goto("/panel/incidentes");
  await page.getByRole("link", { name: "Nuevo incidente" }).click();
  await expect(page).toHaveURL(/\/panel\/incidentes\/nuevo$/);
  return enviarIncidente(page, tipo);
}

// Alta por API, solo para preparar datos (mismos campos que el formulario).
async function crearIncidenteApi(request: APIRequestContext, cookie: string, tipo: string): Promise<string> {
  const r = await llamarApi(request, "POST", `${BASE}/api/v1/incidentes`, cookie, {
    tipo, origen: "Externo", sistemas_afectados: "Registro de clientes", alcance: "1.200 registros", punto_contacto: "Equipo de seguridad",
    descripcion: "Acceso no autorizado.", consecuencias: "Exposición de datos de contacto.", medidas_inmediatas: "Credenciales bloqueadas.",
    fecha_hora: new Date(Date.now() - 2 * 3_600_000).toISOString(), rats: [],
  });
  expect(r.status()).toBe(201);
  return ((await r.json()) as { incidente_sys_id: string }).incidente_sys_id;
}

// Evaluación de impacto: probabilidad, impacto y nivel asignado Medio (sin ajuste), sin notificar a la APDP.
// Selectores por combobox: la matriz de riesgo de la página también contiene las palabras "Probabilidad" e "Impacto".
async function rellenarEvaluacion(page: Page, titulares: string) {
  await esperarHidratacion(page);
  await page.getByLabel("Tipología de datos afectados").fill("Datos de contacto e identificación");
  await page.getByLabel("Titulares afectados").fill(titulares);
  await page.getByLabel("Sistemas afectados (cantidad)").fill("2");
  await page.getByRole("combobox", { name: /^Probabilidad/ }).selectOption("Medio");
  await page.getByRole("combobox", { name: /^Impacto/ }).selectOption("Medio");
  await page.getByRole("combobox", { name: /^Nivel asignado/ }).selectOption("Medio");
  await page.getByRole("radio", { name: "No corresponde notificar" }).check();
  await page.getByLabel("Fundamento de la decisión").fill("Riesgo medio: no es necesario notificar a la APDP.");
}

test.describe("HU-24 a HU-27 · incidentes con rol DPO", () => {
  test("DPO ve Incidentes en el menú y en el listado, igual que SUPERADMIN", async ({ browser }) => {
    const dpo = await contextoConRol(browser, "DPO", BASE);
    const sup = await contextoConRol(browser, "SUPERADMIN", BASE);

    const menu = (page: Page) => page.locator("nav.nav a").allTextContents().then((t) => t.map((s) => s.trim()));
    const menuDpo = await menu(dpo.page);
    expect(menuDpo).toContain("Incidentes");
    expect(menuDpo).toEqual(await menu(sup.page));
    await expect(dpo.page.locator(".usuario-rol")).toHaveText("Delegado de Protección de Datos");

    await dpo.page.locator("nav.nav").getByRole("link", { name: "Incidentes", exact: true }).click();
    await expect(dpo.page).toHaveURL(/\/panel\/incidentes$/);
    await expect(dpo.page.getByRole("heading", { level: 1, name: "Incidentes" })).toBeVisible();
    await expect(dpo.page.getByRole("heading", { name: "Historial de incidentes" })).toBeVisible();
    await expect(dpo.page.getByRole("link", { name: "Nuevo incidente" })).toBeVisible();
    expect(await accionesVisibles(dpo.page)).toEqual(["Nuevo incidente"]);

    await sup.page.goto("/panel/incidentes");
    await expect(sup.page.getByRole("link", { name: "Nuevo incidente" })).toBeVisible();
    expect(await accionesVisibles(sup.page)).toEqual(["Nuevo incidente"]);
    await dpo.ctx.close();
    await sup.ctx.close();
  });

  test("DPO registra un incidente por el formulario: valida, nace Abierto y aparece en el listado", async ({ browser }) => {
    const dpo = await contextoConRol(browser, "DPO", BASE);
    await dpo.page.goto("/panel/incidentes");
    await dpo.page.getByRole("link", { name: "Nuevo incidente" }).click();
    await expect(dpo.page).toHaveURL(/\/panel\/incidentes\/nuevo$/);

    // Sin datos: no navega y marca los campos obligatorios.
    await vaciarAlta(dpo.page);
    await dpo.page.getByRole("button", { name: "Registrar incidente" }).click();
    await expect(dpo.page.getByText("Revisa los campos marcados.")).toBeVisible();
    await expect(dpo.page.getByLabel("Descripción")).toHaveAttribute("aria-invalid", "true");
    await expect(dpo.page).toHaveURL(/\/panel\/incidentes\/nuevo$/);

    const tipo = `Phishing E2E ${Date.now()}`;
    const id = await enviarIncidente(dpo.page, tipo);
    await expect(dpo.page.getByRole("heading", { level: 1 })).toHaveText(`${id} · ${tipo}`);
    await expect(estadoActual(dpo.page)).toHaveText("Abierto");
    await expect(dpo.page.getByRole("button", { name: "Iniciar evaluación" })).toBeVisible();

    await dpo.page.goto("/panel/incidentes");
    const fila = dpo.page.getByRole("row").filter({ hasText: id });
    await expect(fila).toBeVisible();
    await expect(fila.getByText("Abierto", { exact: true })).toBeVisible();
    await dpo.ctx.close();
  });

  test("DPO inicia la evaluación, la registra y hace una nueva evaluación (Abierto → En evaluación → En mitigación)", async ({ browser }) => {
    const dpo = await contextoConRol(browser, "DPO", BASE);
    const sup = await contextoConRol(browser, "SUPERADMIN", BASE);
    const id = await registrarIncidente(dpo.page, `Ransomware E2E ${Date.now()}`);
    await comparar(dpo.page, sup.page, id, "Abierto", ["Iniciar evaluación"]);

    await dpo.page.goto(`/panel/incidentes/${id}`);
    await pulsarAccion(dpo.page, "Iniciar evaluación");
    await expect(estadoActual(dpo.page)).toHaveText("En evaluación");
    await comparar(dpo.page, sup.page, id, "En evaluación", ["Registrar evaluación", "Guardar evaluación"]);

    await rellenarEvaluacion(dpo.page, "120");
    await pulsarAccion(dpo.page, "Guardar evaluación");
    await expect(estadoActual(dpo.page)).toHaveText("En mitigación");
    await comparar(dpo.page, sup.page, id, "En mitigación", ["Registrar nueva evaluación", "Guardar evaluación", "Cerrar incidente"]);

    // Evaluación previa: el formulario de nueva evaluación parte de lo guardado y se registra otra.
    await expect(dpo.page.getByLabel("Titulares afectados")).toHaveValue("120");
    await expect(dpo.page.getByRole("combobox", { name: /^Probabilidad/ })).toHaveValue("Medio");
    await esperarHidratacion(dpo.page);
    await dpo.page.getByLabel("Titulares afectados").fill("150");
    await pulsarAccion(dpo.page, "Guardar evaluación");
    await expect(dpo.page.getByText("(2 evaluaciones registradas)")).toBeVisible();
    await expect(estadoActual(dpo.page)).toHaveText("En mitigación");

    // La línea de tiempo registra al DPO como autor de los cambios de estado.
    await expect(dpo.page.locator("ol.flujo")).toContainText("DPO E2E");
    await dpo.ctx.close();
    await sup.ctx.close();
  });

  test("DPO cierra el incidente con resumen y verificación, y lo reabre con justificación", async ({ browser }) => {
    const dpo = await contextoConRol(browser, "DPO", BASE);
    const sup = await contextoConRol(browser, "SUPERADMIN", BASE);
    const id = await registrarIncidente(dpo.page, `Malware E2E ${Date.now()}`);
    await dpo.page.goto(`/panel/incidentes/${id}`);
    await pulsarAccion(dpo.page, "Iniciar evaluación");
    await rellenarEvaluacion(dpo.page, "80");
    await pulsarAccion(dpo.page, "Guardar evaluación");
    await expect(estadoActual(dpo.page)).toHaveText("En mitigación");

    // Cerrar exige resumen de seguimiento y la verificación de la mitigación.
    await esperarHidratacion(dpo.page);
    const cerrar = dpo.page.getByRole("button", { name: "Cerrar incidente" });
    const resumen = dpo.page.getByLabel("Resumen de seguimiento");
    const verificado = dpo.page.getByRole("checkbox", { name: "Verifiqué que las acciones de mitigación se ejecutaron" });
    await resumen.fill("");
    await verificado.check();
    await expect(cerrar).toBeDisabled();
    await resumen.fill("Credenciales rotadas y accesos auditados.");
    await verificado.uncheck();
    await expect(cerrar).toBeDisabled();
    await verificado.check();
    await expect(cerrar).toBeEnabled();
    await pulsarAccion(dpo.page, "Cerrar incidente");
    await expect(estadoActual(dpo.page)).toHaveText("Cerrado");
    await expect(dpo.page.getByRole("heading", { name: "Resumen de seguimiento (cierre)" })).toBeVisible();
    await comparar(dpo.page, sup.page, id, "Cerrado", ["Reabrir incidente"]);

    // Reabrir exige justificación.
    await esperarHidratacion(dpo.page);
    const reabrir = dpo.page.getByRole("button", { name: "Reabrir incidente" });
    await expect(reabrir).toBeDisabled();
    await dpo.page.getByLabel("Justificación de la reapertura").fill("Aparecieron accesos posteriores al cierre.");
    await pulsarAccion(dpo.page, "Reabrir incidente");
    await expect(estadoActual(dpo.page)).toHaveText("En evaluación");
    await comparar(dpo.page, sup.page, id, "En evaluación", ["Registrar nueva evaluación", "Guardar evaluación"]);
    await dpo.ctx.close();
    await sup.ctx.close();
  });

  test("OPERATIVO no accede a Incidentes: sin menú, sin alta ni detalle, y la API responde 403", async ({ browser, request }) => {
    const dpo = await contextoConRol(browser, "DPO", BASE);
    const tipo = `Fuga E2E ${Date.now()}`;
    const id = await registrarIncidente(dpo.page, tipo);

    const op = await contextoConRol(browser, "OPERATIVO", BASE);
    await expect(op.page.locator("nav.nav").getByRole("link", { name: "Incidentes" })).toHaveCount(0);
    for (const ruta of ["/panel/incidentes", "/panel/incidentes/nuevo", `/panel/incidentes/${id}`]) {
      await op.page.goto(ruta);
      await expect(op.page.getByRole("heading", { name: "Acceso denegado" })).toBeVisible();
      await expect(op.page.getByText(tipo)).toHaveCount(0);
      await expect(op.page.getByRole("button", { name: "Registrar incidente" })).toHaveCount(0);
    }

    const cookie = await cookieSesion(op.page);
    const listado = await llamarApi(request, "GET", `${BASE}/api/v1/incidentes`, cookie);
    expect(listado.status()).toBe(403);
    expect(await listado.text()).not.toContain(tipo);
    expect((await llamarApi(request, "GET", `${BASE}/api/v1/incidentes/${id}`, cookie)).status()).toBe(403);
    const alta = await llamarApi(request, "POST", `${BASE}/api/v1/incidentes`, cookie, {
      tipo: "Intruso E2E", origen: "Externo", sistemas_afectados: "Sistema", alcance: "1", punto_contacto: "Nadie",
      descripcion: "Intento", consecuencias: "Ninguna", medidas_inmediatas: "Ninguna",
      fecha_hora: new Date(Date.now() - 3_600_000).toISOString(), rats: [],
    });
    expect(alta.status()).toBe(403);
    expect((await llamarApi(request, "PATCH", `${BASE}/api/v1/incidentes/${id}/estado`, cookie, { a: "EN_EVALUACION" })).status()).toBe(403);
    expect((await llamarApi(request, "POST", `${BASE}/api/v1/incidentes/${id}/evaluacion`, cookie, {})).status()).toBe(403);

    // El incidente sigue Abierto y el intento queda en auditoría (HU-05 criterio 4).
    await dpo.page.goto(`/panel/incidentes/${id}`);
    await expect(estadoActual(dpo.page)).toHaveText("Abierto");
    await dpo.page.goto("/panel/auditoria?modulo=incidentes&accion=ACCESO_DENEGADO");
    await expect(dpo.page.getByRole("cell", { name: /ACCESO_DENEGADO/ }).first()).toBeVisible();
    await dpo.ctx.close();
    await op.ctx.close();
  });

  test("la API de incidentes responde al DPO igual que al Superadministrador", async ({ browser, request }) => {
    const dpo = await contextoConRol(browser, "DPO", BASE);
    const sup = await contextoConRol(browser, "SUPERADMIN", BASE);
    const id = await registrarIncidente(dpo.page, `API E2E ${Date.now()}`);

    const resumen = async (cookie: string) => {
      const lista = await llamarApi(request, "GET", `${BASE}/api/v1/incidentes`, cookie);
      const detalle = await llamarApi(request, "GET", `${BASE}/api/v1/incidentes/${id}`, cookie);
      const cuerpo = (await detalle.json()) as { estado: string; historial: unknown[] };
      return { listado: lista.status(), detalle: detalle.status(), estado: cuerpo.estado, historial: cuerpo.historial.length };
    };
    const respuestaDpo = await resumen(await cookieSesion(dpo.page));
    expect(respuestaDpo).toEqual({ listado: 200, detalle: 200, estado: "ABIERTO", historial: 1 });
    expect(await resumen(await cookieSesion(sup.page))).toEqual(respuestaDpo);
    await dpo.ctx.close();
    await sup.ctx.close();
  });

  test("tras 'Iniciar evaluación' el detalle muestra el estado nuevo sin recargar", async ({ browser, request }) => {
    const dpo = await contextoConRol(browser, "DPO", BASE);
    const cookie = await cookieSesion(dpo.page);
    for (let i = 0; i < 4; i++) {
      const id = await crearIncidenteApi(request, cookie, `Refresco ${i} ${Date.now()}`);
      await dpo.page.goto(`/panel/incidentes/${id}`);
      await esperarHidratacion(dpo.page);
      await dpo.page.getByRole("button", { name: "Iniciar evaluación" }).click();
      await expect(estadoActual(dpo.page)).toHaveText("En evaluación", { timeout: 10_000 });
    }
    await dpo.ctx.close();
  });
});
