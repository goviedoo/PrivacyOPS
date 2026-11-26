// Navegación tras guardar en los formularios de usuarios y RAT: la URL debe cambiar y el aviso debe verse.
// Cuatro casos: alta de usuario, desactivación de usuario, alta de RAT y edición de RAT.
import { expect, test, type Page } from "@playwright/test";
import { loginUI } from "./helpers";

// Valores válidos para el alta de un RAT (mismos que la prueba de API de vulnerabilidades). Se escriben por nombre de campo.
const DATOS_RAT: Record<string, string> = {
  proceso: "Nómina", actividad_tratamiento: "Pago mensual", descripcion: "Liquidación de sueldos", area_propietaria: "RRHH",
  responsable_interno: "Jefe de RRHH", cat_finalidad_id: "F01", finalidad_especifica: "Pagar remuneraciones", cat_categoria_titular_id: "T02",
  categoria_dato_max_id: "D01", origen_datos: "Titular directamente", mecanismo_obtencion: "Contrato", operaciones: "Registro",
  sistemas: "Sistema de nómina", intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "5 años",
  fundamento_plazo_eliminacion: "Plazo legal", medidas_seguridad: "Acceso por rol", evidencia_seguridad: "Política v2",
  medio_informacion: "Cláusula contractual", canal_derechos: "correo",
};

// Rellena los campos visibles del paso actual que figuren en DATOS_RAT (selects por valor, resto por texto).
async function rellenarPasoRat(page: Page) {
  const campos = page.locator("form [name]:visible");
  const total = await campos.count();
  for (let i = 0; i < total; i++) {
    const control = campos.nth(i);
    const nombre = (await control.getAttribute("name")) ?? "";
    if (!(nombre in DATOS_RAT)) continue;
    const tag = await control.evaluate((el) => el.tagName.toLowerCase());
    if (tag === "select") await control.selectOption(DATOS_RAT[nombre]);
    else await control.fill(DATOS_RAT[nombre]);
  }
}

async function crearUsuario(page: Page, correo: string, nombre: string) {
  await page.goto("/panel/usuarios/nuevo");
  await page.getByLabel("Nombre completo").fill(nombre);
  await page.getByLabel("Correo electrónico").fill(correo);
  await page.getByLabel("Rol").selectOption("AUDITOR");
  await page.getByLabel(/^Contraseña/).fill("Clave-Segura-2026");
  await page.getByLabel("Confirmar contraseña").fill("Clave-Segura-2026");
  await page.getByRole("button", { name: "Crear usuario" }).click();
  await expect(page).toHaveURL(/\/panel\/usuarios\?aviso=creado$/);
  await expect(page.getByText("Usuario creado. Ya aparece en el listado.")).toBeVisible();
}

test.describe("navegación tras guardar", () => {
  test.beforeEach(async ({ page }) => loginUI(page, "SUPERADMIN"));

  test("1. alta de usuario navega al listado con aviso", async ({ page }) => {
    const id = Date.now();
    await crearUsuario(page, `nav-alta-${id}@test.local`, `Nav Alta ${id}`);
    await expect(page.getByRole("cell", { name: `Nav Alta ${id}`, exact: true })).toBeVisible();
  });

  test("2. desactivar usuario navega al listado con aviso", async ({ page }) => {
    const id = Date.now();
    const nombre = `Nav Desactiva ${id}`;
    await crearUsuario(page, `nav-desactiva-${id}@test.local`, nombre);
    await page.getByRole("row").filter({ hasText: nombre }).getByRole("link", { name: `Editar a ${nombre}` }).click();
    await expect(page).toHaveURL(/\/panel\/usuarios\/[^/]+$/);
    await page.getByRole("button", { name: "Desactivar cuenta" }).click();
    await page.getByRole("button", { name: "Sí, desactivar" }).click();
    await expect(page).toHaveURL(/\/panel\/usuarios\?aviso=desactivada$/);
    await expect(page.getByText("Cuenta desactivada. No podrá iniciar sesión.")).toBeVisible();
  });

  test("3. alta de RAT navega a la ficha del RAT creado", async ({ page }) => {
    await page.goto("/panel/rat/nuevo");
    for (let paso = 0; paso < 4; paso++) {
      await rellenarPasoRat(page);
      await page.getByRole("button", { name: "Siguiente" }).click();
    }
    await rellenarPasoRat(page);
    await page.getByRole("button", { name: "Crear tratamiento" }).click();
    await expect(page).toHaveURL(/\/panel\/rat\/(?!nuevo$)[^/?]+$/);
    await expect(page.getByRole("heading", { level: 1, name: DATOS_RAT.actividad_tratamiento })).toBeVisible();
  });

  test("4. edición de RAT muestra la confirmación sin cambiar de página", async ({ page }) => {
    await page.goto("/panel/rat/nuevo");
    for (let paso = 0; paso < 4; paso++) {
      await rellenarPasoRat(page);
      await page.getByRole("button", { name: "Siguiente" }).click();
    }
    await rellenarPasoRat(page);
    await page.getByRole("button", { name: "Crear tratamiento" }).click();
    await expect(page).toHaveURL(/\/panel\/rat\/(?!nuevo$)[^/?]+$/);
    const urlFicha = page.url();

    // El detalle también tiene "Descripción del control" (evaluación de riesgo): se apunta al campo del RAT.
    await page.getByRole("textbox", { name: /^Descripción · / }).fill(`Liquidación editada ${Date.now()}`);
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Cambios guardados", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(urlFicha);
  });
});
