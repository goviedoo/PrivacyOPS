// Evidencia del consentimiento (Ley 21.719, art. 12): el DPO invita a un titular desde la ficha del RAT, el titular
// acepta en la página pública /consentimiento (sin sesión) y el DPO confirma la base eligiendo la evidencia del término.
import { expect, test, type Page } from "@playwright/test";
import { contextoConRol, cookieSesion, llamarApi } from "./helpers";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";
const TITULAR = { rut: "15.678.903-8", nombre: "Carla Muñoz Rivas", correo: "carla.e2e@test.local" };
// F09 (marketing) + T02 + D01: la base sugerida es el consentimiento.
const RAT = {
  proceso: "Marketing", actividad_tratamiento: "Boletín E2E consentimiento", descripcion: "Boletín mensual a suscriptores",
  area_propietaria: "Área marketing E2E", responsable_interno: "Jefa de Marketing", cat_finalidad_id: "F09",
  finalidad_especifica: "Enviar el boletín informativo mensual", cat_categoria_titular_id: "T02", categoria_dato_max_id: "D01",
  origen_datos: "Titular directamente", mecanismo_obtencion: "Formulario", operaciones: "Registro", sistemas: "Sistema",
  intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "5 años",
  fundamento_plazo_eliminacion: "Plazo legal", medidas_seguridad: "Acceso por rol", evidencia_seguridad: "Política",
  medio_informacion: "Cláusula contractual", canal_derechos: "correo",
};

async function abrirLicitud(page: Page, ratId: string) {
  await page.goto(`/panel/rat/${ratId}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /Finalidad y licitud/ }).click();
}

test("invitar → aceptar en /consentimiento → confirmar la base con la evidencia del término", async ({ browser, request }) => {
  const { ctx, page } = await contextoConRol(browser, "DPO", BASE);
  const r = await llamarApi(request, "POST", `${BASE}/api/v1/rat`, await cookieSesion(page), RAT);
  expect(r.status(), await r.text()).toBe(201);
  const ratId: string = (await r.json()).tratamiento_id;

  // 1. El DPO invita al titular desde la ficha.
  await page.goto(`/panel/rat/${ratId}`);
  await page.waitForLoadState("networkidle");
  const seccion = page.locator("section", { has: page.getByRole("heading", { name: "Consentimientos de titulares" }) });
  await seccion.getByRole("button", { name: "Invitar titular" }).click();
  await seccion.getByLabel("RUT").fill(TITULAR.rut);
  await seccion.getByLabel("Nombre completo").fill(TITULAR.nombre);
  await seccion.getByLabel("Correo").fill(TITULAR.correo);
  await seccion.getByRole("button", { name: "Crear invitación" }).click();
  await expect(seccion.getByText(/Invitación creada para Carla M\./)).toBeVisible();
  await expect(seccion.getByRole("cell", { name: "Pendiente" })).toBeVisible();

  // 2. El titular, sin cuenta, acepta en la página pública.
  const publico = await browser.newContext({ baseURL: BASE, locale: "es-CL" });
  const titular = await publico.newPage();
  await titular.goto("/consentimiento");
  await titular.waitForLoadState("networkidle");
  await titular.getByLabel("RUT").fill(TITULAR.rut);
  await titular.getByLabel("Correo electrónico").fill(TITULAR.correo);
  await titular.getByRole("button", { name: "Ver mis solicitudes" }).click();
  await expect(titular.getByRole("heading", { name: "Hola, Carla" })).toBeVisible();
  const solicitud = titular.locator("article", { has: titular.getByRole("heading", { name: RAT.actividad_tratamiento }) });
  await expect(solicitud.getByText(/Enviar el boletín informativo mensual/).first()).toBeVisible();
  await solicitud.getByRole("button", { name: "Acepto", exact: true }).click();
  await expect(solicitud.getByText("Otorgado").first()).toBeVisible();
  await publico.close();

  // 3. El DPO confirma la base: la evidencia ya existe, está elegida y cuenta al titular que otorgó.
  await abrirLicitud(page, ratId);
  const panel = page.locator(".base-panel");
  const evidencia = panel.getByRole("radiogroup", { name: "Evidencia del consentimiento" });
  const opcion = evidencia.getByRole("radio", { name: new RegExp(`EVI-${ratId}-[0-9a-f]{12}`) });
  await expect(opcion).toBeChecked();
  await expect(evidencia).toContainText("1 otorgado");
  await expect(evidencia.getByRole("radio", { name: /Término actual/ })).toHaveCount(0);
  await expect(panel.getByLabel(/¿Cómo se obtuvo el consentimiento\?/)).toHaveValue(/sistema de la empresa/);
  await expect(panel.getByLabel(/Cómo puede revocarlo el titular/)).toHaveValue(/mismo medio del otorgamiento/);
  const evidenciaId = (await evidencia.locator("label.opcion-activa strong").innerText()).trim();

  await panel.getByRole("button", { name: "Confirmar base" }).click();
  await expect(panel.getByText("Base confirmada").first()).toBeVisible();

  // 4. Lo guardado: la subtabla apunta a esa evidencia y el titular queda ligado a la misma versión.
  const rat = await (await llamarApi(request, "GET", `${BASE}/api/v1/rat/${ratId}`, await cookieSesion(page))).json();
  expect(rat.estado_base_licitud).toBe("revisado");
  expect(JSON.stringify(rat)).toContain(evidenciaId);
  await page.reload();
  await page.waitForLoadState("networkidle");
  await seccion.getByRole("button", { name: /Ver detalle de Carla/ }).click();
  await expect(seccion.locator("tr.fila-detalle:not([hidden])")).toContainText(evidenciaId);

  await ctx.close();
});
