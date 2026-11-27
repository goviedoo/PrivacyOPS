// DPO con los mismos permisos que el Superadministrador en riesgos, reportes y dashboard (HU-21, HU-22, HU-23, HU-33).
// OPERATIVO no accede a riesgos ni a reportes. Los RAT se crean por API; la evaluación y el plan se registran por la UI.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { contextoConRol, cookieSesion, llamarApi, loginUI } from "./helpers";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";

// Cuerpo válido de un RAT en borrador (el mismo que usa tests/riesgos.api.integration.test.ts).
function cuerpoRat(actividad: string) {
  return {
    proceso: "Selección",
    actividad_tratamiento: actividad,
    descripcion: "Postulaciones",
    area_propietaria: "RRHH",
    responsable_interno: "Jefe RRHH",
    cat_finalidad_id: "F01",
    finalidad_especifica: "Seleccionar",
    cat_categoria_titular_id: "T02",
    categoria_dato_max_id: "D01",
    origen_datos: "Titular directamente",
    mecanismo_obtencion: "Formulario",
    operaciones: "Registro",
    sistemas: "ATS",
    intervienen_terceros: "No",
    transferencia_internacional: "No",
    plazo_conservacion: "1 año",
    fundamento_plazo_eliminacion: "Interno",
    medidas_seguridad: "Rol",
    evidencia_seguridad: "Política",
    medio_informacion: "Cláusula contractual",
    canal_derechos: "correo",
  };
}

// Probabilidad Medio e impacto Alto (inherente Alto) con un control organizacional.
const EVALUACION = { probabilidad: "Medio", impacto: "Alto", controles: [{ tipo: "ORGANIZACIONAL", descripcion: "Política de accesos" }] };

async function crearRat(request: APIRequestContext, cookie: string, etiqueta: string): Promise<string> {
  const r = await llamarApi(request, "POST", "/api/v1/rat", cookie, cuerpoRat(`${etiqueta} ${Date.now()}`));
  expect(r.status(), await r.text()).toBe(201);
  return (await r.json()).tratamiento_id;
}

async function evaluarApi(request: APIRequestContext, cookie: string, ratId: string) {
  const r = await llamarApi(request, "POST", `/api/v1/rat/${ratId}/evaluaciones`, cookie, EVALUACION);
  expect(r.status(), await r.text()).toBe(201);
}

async function accionApi(request: APIRequestContext, cookie: string, ratId: string, descripcion: string, inicio: string, termino: string): Promise<string> {
  const r = await llamarApi(request, "POST", "/api/v1/mitigacion", cookie, {
    tratamiento_id: ratId, descripcion, responsable: "Jefe de TI", fecha_inicio: inicio, fecha_termino: termino,
  });
  expect(r.status(), await r.text()).toBe(201);
  return (await r.json()).accion_mitigacion_id;
}

const evaluacion = (page: Page) => page.getByRole("region", { name: "Evaluación de riesgo" });
const plan = (page: Page) => page.getByRole("region", { name: "Plan de mitigación" });

// Alta desde "Nueva acción" en la ficha. Devuelve el id que asigna la API.
async function registrarAccionUI(page: Page, descripcion: string, inicio: string, termino: string): Promise<string> {
  const p = plan(page);
  const respuesta = page.waitForResponse((r) => r.url().endsWith("/api/v1/mitigacion") && r.request().method() === "POST");
  await p.getByLabel("Descripción obligatorio", { exact: true }).fill(descripcion);
  await p.getByLabel("Responsable obligatorio", { exact: true }).fill("Jefe de TI");
  await p.getByLabel("Fecha de inicio obligatorio", { exact: true }).fill(inicio);
  await p.getByLabel("Fecha de término obligatorio", { exact: true }).fill(termino);
  await p.getByRole("button", { name: "Añadir acción", exact: true }).click();
  const r = await respuesta;
  expect(r.status()).toBe(201);
  await expect(p.getByRole("status")).toHaveText("Acción registrada");
  const id = (await r.json()).accion_mitigacion_id;
  await expect(plan(page).getByRole("combobox", { name: `Estado de ${id}`, exact: true })).toBeVisible();
  return id;
}

// Cambia el estado de una acción desde su select de la ficha, espera la confirmación de la API y comprueba el dato guardado.
async function cambiarEstadoUI(page: Page, idAccion: string, etiqueta: "En curso" | "Completado", valorEsperado: string) {
  const respuesta = page.waitForResponse((r) => r.url().endsWith(`/api/v1/mitigacion/${idAccion}`) && r.request().method() === "PATCH");
  await plan(page).getByRole("combobox", { name: `Estado de ${idAccion}`, exact: true }).selectOption({ label: etiqueta });
  expect((await respuesta).status()).toBe(200);
  await expect(plan(page).getByRole("status")).toHaveText("Estado actualizado");
  await expect(plan(page).getByRole("combobox", { name: `Estado de ${idAccion}`, exact: true })).toHaveValue(valorEsperado);
}

// Cifra de la tarjeta de indicador con esa etiqueta.
async function valorIndicador(page: Page, etiqueta: string): Promise<number> {
  return Number(await page.locator(".indicador").filter({ hasText: etiqueta }).locator(".indicador-valor").innerText());
}

// "N acciones vencidas" en el detalle de la tarjeta "Riesgos críticos vigentes" de Inicio.
async function accionesVencidasEnInicio(page: Page): Promise<number> {
  const detalle = await page.locator(".indicador").filter({ hasText: "Riesgos críticos vigentes" }).locator(".indicador-detalle").innerText();
  return Number(detalle.match(/(\d+) acci[oó]n(?:es)? vencida/)?.[1]);
}

test.describe("HU-33 · DPO · dashboard", () => {
  test("ve los mismos bloques e indicadores que el Superadministrador", async ({ browser }) => {
    const sa = await contextoConRol(browser, "SUPERADMIN", BASE);
    const dpo = await contextoConRol(browser, "DPO", BASE);
    const resumen = async (page: Page) => ({
      indicadores: await page.locator(".indicador").allInnerTexts(),
      secciones: await page.getByRole("heading", { level: 2 }).allInnerTexts(),
      menu: await page.getByRole("navigation").getByRole("link").allInnerTexts(),
    });
    const referencia = await resumen(sa.page);
    expect(referencia.indicadores.length).toBeGreaterThan(0);
    expect(await resumen(dpo.page)).toEqual(referencia);
    await sa.ctx.close();
    await dpo.ctx.close();
  });

  test("muestra los indicadores de RAT, incidentes y riesgos, y el estado de tratamientos", async ({ page }) => {
    await loginUI(page, "DPO");
    for (const etiqueta of ["Solicitudes ARCO+ pendientes", "RAT en revisión", "Incidentes abiertos", "Riesgos críticos vigentes", "Solicitudes ARCO+ vencidas", "Reportes pendientes de envío"]) {
      await expect(page.getByText(etiqueta, { exact: true })).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: "Estado de tratamientos" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Accesos rápidos" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Nuevo RAT/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Crear usuario/ })).toBeVisible();
  });

  test("el indicador de riesgos lleva a Riesgos y KPIs", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.locator(".indicador").filter({ hasText: "Riesgos críticos vigentes" }).click();
    await expect(page).toHaveURL(/\/panel\/riesgos$/);
    await expect(page.getByRole("heading", { level: 1, name: "Riesgos y KPIs" })).toBeVisible();
  });
});

test.describe("HU-23 · DPO · Riesgos y KPIs", () => {
  test("accede desde el menú y ve indicadores, secciones y riesgo consolidado", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.getByRole("navigation").getByRole("link", { name: "Riesgos y KPIs", exact: true }).click();
    await expect(page).toHaveURL(/\/panel\/riesgos$/);
    await expect(page.getByRole("heading", { level: 1, name: "Riesgos y KPIs" })).toBeVisible();
    for (const etiqueta of ["RAT validados (vigentes)", "Completitud promedio (%)", "Riesgos altos o críticos", "Acciones de mitigación vencidas"]) {
      await expect(page.getByText(etiqueta, { exact: true })).toBeVisible();
    }
    for (const titulo of ["RAT por estado", "RAT vigentes por nivel de riesgo", "Riesgo consolidado de tratamientos vigentes", "Vencimientos próximos", "Acciones de mitigación"]) {
      await expect(page.getByRole("heading", { level: 2, name: titulo, exact: true })).toBeVisible();
    }
  });

  test("filtra por estado del RAT", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.goto("/panel/riesgos");
    await page.getByLabel("Estado", { exact: true }).selectOption("Borrador");
    await page.getByRole("button", { name: "Filtrar", exact: true }).click();
    await expect(page).toHaveURL(/[?&]estado=Borrador/);
    await expect(page.getByRole("link", { name: "Limpiar filtros", exact: true })).toBeVisible();
  });

  test("Limpiar filtros vuelve a Riesgos y KPIs sin filtros", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.goto("/panel/riesgos?estado=Borrador");
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Limpiar filtros", exact: true }).click();
    await expect(page).toHaveURL(/\/panel\/riesgos$/);
    await expect(page.getByRole("link", { name: "Limpiar filtros", exact: true })).toHaveCount(0);
  });
});

test.describe("HU-21 · HU-22 · DPO · Reportes de mitigación", () => {
  test("accede desde el menú y ve el historial y la configuración de entrega", async ({ page }) => {
    await loginUI(page, "DPO");
    await page.getByRole("navigation").getByRole("link", { name: "Reportes de mitigación", exact: true }).click();
    await expect(page).toHaveURL(/\/panel\/reportes$/);
    await expect(page.getByRole("heading", { level: 1, name: /Reportes de mitigación/ })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Historial de reportes", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Configuración de entrega", exact: true })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByLabel("Correo destinatario")).toBeVisible();
  });
});

test.describe("HU-21 · HU-22 · DPO · evaluación y plan de mitigación en la ficha del RAT", () => {
  test("registra una evaluación de riesgo por la UI y queda como vigente con su histórico", async ({ page, request }) => {
    await loginUI(page, "DPO");
    const ratId = await crearRat(request, await cookieSesion(page), "Evaluación DPO");
    await page.goto(`/panel/rat/${ratId}`);
    const ev = evaluacion(page);
    await expect(ev).toBeVisible();

    // Medio x Alto = inherente Alto; dos tipos de control distintos bajan el residual a Medio.
    const celda = ev.getByRole("button", { name: "Probabilidad Medio, impacto Alto: nivel Alto", exact: true });
    await celda.click();
    await expect(celda).toHaveAttribute("aria-pressed", "true");
    // El formulario trae un control vacío (con NEXT_PUBLIC_DEMO=1 trae dos): se añade solo si falta el segundo.
    if ((await ev.getByLabel(/^Descripción del control \d+$/).count()) < 2) {
      await ev.getByRole("button", { name: "Añadir control", exact: true }).click();
    }
    await ev.getByLabel("Tipo del control 1", { exact: true }).selectOption("TECNICO");
    await ev.getByLabel("Descripción del control 1", { exact: true }).fill("Cifrado de la base de remuneraciones");
    await ev.getByLabel("Tipo del control 2", { exact: true }).selectOption("ORGANIZACIONAL");
    await ev.getByLabel("Descripción del control 2", { exact: true }).fill("Revisión trimestral de accesos");
    await expect(ev.getByText("Probabilidad Medio · Impacto Alto → inherente Alto · residual Medio")).toBeVisible();
    await ev.getByLabel(/Referencia de la EIPD/).fill("No requerida: sin gran escala");

    await ev.getByRole("button", { name: "Registrar evaluación", exact: true }).click();
    await expect(ev.getByRole("status")).toHaveText("Evaluación registrada");
    await expect(evaluacion(page).getByText(/Vigente: inherente Alto · residual Medio/)).toBeVisible();
    const fila = ev.getByRole("row").filter({ hasText: "DPO E2E" });
    await expect(fila).toContainText("Medio / Alto");
    await expect(fila.getByText("Vigente", { exact: true })).toBeVisible();
  });

  test("registra una acción de mitigación por la UI y cambia su estado Pendiente, En curso y Completado", async ({ page, request }) => {
    await loginUI(page, "DPO");
    const cookie = await cookieSesion(page);
    const ratId = await crearRat(request, cookie, "Acción DPO");
    await evaluarApi(request, cookie, ratId);
    await page.goto(`/panel/rat/${ratId}`);

    const id = await registrarAccionUI(page, "Capacitar al personal de RRHH en tratamiento de datos", "2026-12-01", "2027-01-31");
    await expect(plan(page).getByRole("combobox", { name: `Estado de ${id}`, exact: true })).toHaveValue("PENDIENTE");
    await cambiarEstadoUI(page, id, "En curso", "EN_CURSO");
    await cambiarEstadoUI(page, id, "Completado", "COMPLETADO");
  });

  test("una acción pendiente aparece en Riesgos y KPIs y deja de aparecer al completarse", async ({ page, request }) => {
    await loginUI(page, "DPO");
    const cookie = await cookieSesion(page);
    const ratId = await crearRat(request, cookie, "KPI DPO");
    await evaluarApi(request, cookie, ratId);
    const idAccion = await accionApi(request, cookie, ratId, "Revisar contratos con encargados", "2026-12-01", "2027-01-31");
    const enlace = page.getByRole("link", { name: `${idAccion} · ${ratId}`, exact: true });

    await page.goto("/panel/riesgos");
    await expect(enlace).toBeVisible();

    await page.goto(`/panel/rat/${ratId}`);
    await cambiarEstadoUI(page, idAccion, "Completado", "COMPLETADO");
    await page.goto("/panel/riesgos");
    await expect(page.getByRole("heading", { level: 2, name: "Acciones de mitigación", exact: true })).toBeVisible();
    await expect(enlace).toHaveCount(0);
  });

  test("una acción con plazo vencido se marca como vencida y suma a los indicadores de riesgos", async ({ page, request }) => {
    await loginUI(page, "DPO");
    const cookie = await cookieSesion(page);
    const ratId = await crearRat(request, cookie, "Vencida DPO");
    await evaluarApi(request, cookie, ratId);

    await page.goto("/panel");
    const inicioAntes = await accionesVencidasEnInicio(page);
    await page.goto("/panel/riesgos");
    const kpiAntes = await valorIndicador(page, "Acciones de mitigación vencidas");

    await page.goto(`/panel/rat/${ratId}`);
    await registrarAccionUI(page, "Actualizar matriz de accesos", "2020-01-01", "2020-02-01");
    await expect(plan(page).getByRole("row").filter({ hasText: "Actualizar matriz de accesos" }).getByText("Vencida", { exact: true })).toBeVisible();

    await page.goto("/panel/riesgos");
    expect(await valorIndicador(page, "Acciones de mitigación vencidas")).toBe(kpiAntes + 1);
    await page.goto("/panel");
    expect(await accionesVencidasEnInicio(page)).toBe(inicioAntes + 1);
  });

  test("una acción que vence hoy en el calendario de Chile no se marca como vencida", async ({ page, request }) => {
    // El vencimiento se compara con el día de Santiago, no con el UTC (entre las 21:00 y las 24:00 de Chile ya cambió el día UTC).
    const hoyChile = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());

    await loginUI(page, "DPO");
    const cookie = await cookieSesion(page);
    const ratId = await crearRat(request, cookie, "Vence hoy DPO");
    await evaluarApi(request, cookie, ratId);
    await accionApi(request, cookie, ratId, "Acción que vence hoy", "2020-01-01", hoyChile);

    await page.goto(`/panel/rat/${ratId}`);
    const fila = plan(page).getByRole("row").filter({ hasText: "Acción que vence hoy" });
    await expect(fila).toBeVisible();
    await expect(fila.getByText("Vencida", { exact: true })).toHaveCount(0);
  });
});

test.describe("HU-05 · OPERATIVO sin acceso a riesgos ni reportes", () => {
  test("no ve Riesgos y KPIs ni Reportes de mitigación en el menú ni el indicador de riesgos en Inicio", async ({ page }) => {
    await loginUI(page, "OPERATIVO");
    const nav = page.getByRole("navigation");
    await expect(nav.getByRole("link", { name: "Riesgos y KPIs", exact: true })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Reportes de mitigación", exact: true })).toHaveCount(0);
    await expect(page.getByText("Riesgos críticos vigentes", { exact: true })).toHaveCount(0);
  });

  for (const ruta of ["/panel/riesgos", "/panel/reportes"]) {
    test(`${ruta} muestra Acceso denegado y ningún dato del módulo`, async ({ page }) => {
      await loginUI(page, "OPERATIVO");
      await page.goto(ruta);
      await expect(page.getByRole("heading", { name: "Acceso denegado" })).toBeVisible();
      await expect(page.getByRole("table")).toHaveCount(0);
      await expect(page.getByText("Riesgo consolidado de tratamientos vigentes")).toHaveCount(0);
      await expect(page.getByText("Historial de reportes")).toHaveCount(0);
    });
  }

  test("la ficha de un RAT muestra Acceso denegado y no la evaluación ni el plan de mitigación", async ({ page, browser, request }) => {
    const dpo = await contextoConRol(browser, "DPO", BASE);
    const ratId = await crearRat(request, await cookieSesion(dpo.page), "Ficha OPERATIVO");
    await dpo.ctx.close();

    await loginUI(page, "OPERATIVO");
    await page.goto(`/panel/rat/${ratId}`);
    await expect(page.getByRole("heading", { name: "Acceso denegado" })).toBeVisible();
    await expect(evaluacion(page)).toHaveCount(0);
    await expect(plan(page)).toHaveCount(0);
  });

  test("la API de riesgos y mitigación responde 403 y el dashboard no devuelve cifras de riesgos", async ({ page, browser, request }) => {
    const dpo = await contextoConRol(browser, "DPO", BASE);
    const cookieDpo = await cookieSesion(dpo.page);
    const ratId = await crearRat(request, cookieDpo, "API OPERATIVO");
    await evaluarApi(request, cookieDpo, ratId);
    const idAccion = await accionApi(request, cookieDpo, ratId, "Acción vencida API", "2020-01-01", "2020-02-01");
    const dashDpo = await (await llamarApi(request, "GET", "/api/v1/dashboard", cookieDpo)).json();
    expect(dashDpo.riesgos.acciones_vencidas).toBeGreaterThan(0);
    await dpo.ctx.close();

    await loginUI(page, "OPERATIVO");
    const cookie = await cookieSesion(page);
    expect((await llamarApi(request, "GET", `/api/v1/rat/${ratId}/evaluaciones`, cookie)).status()).toBe(403);
    expect((await llamarApi(request, "POST", `/api/v1/rat/${ratId}/evaluaciones`, cookie, EVALUACION)).status()).toBe(403);
    expect((await llamarApi(request, "GET", `/api/v1/mitigacion?rat=${ratId}`, cookie)).status()).toBe(403);
    expect((await llamarApi(request, "POST", "/api/v1/mitigacion", cookie, { tratamiento_id: ratId, descripcion: "Intruso", responsable: "X", fecha_inicio: "2026-12-01", fecha_termino: "2027-01-31" })).status()).toBe(403);
    expect((await llamarApi(request, "PATCH", `/api/v1/mitigacion/${idAccion}`, cookie, { estado: "COMPLETADO" })).status()).toBe(403);

    // El PATCH denegado no cambió la acción: el DPO sigue viéndola pendiente.
    const acciones = await (await llamarApi(request, "GET", `/api/v1/mitigacion?rat=${ratId}`, cookieDpo)).json();
    expect(acciones.find((a: { accion_mitigacion_id: string }) => a.accion_mitigacion_id === idAccion)?.estado).toBe("PENDIENTE");

    const dash = await llamarApi(request, "GET", "/api/v1/dashboard", cookie);
    expect(dash.status()).toBe(200);
    const d = await dash.json();
    expect(d.riesgos).toEqual({ criticos_vigentes: 0, acciones_vencidas: 0 });
    expect(d.alertas.filter((a: { tipo: string }) => a.tipo === "ACCION_VENCIDA")).toEqual([]);
  });
});
