// Responsable de una solicitud ARCO+: el DPO (o SUPERADMIN) asigna un único operativo, que es el único que puede
// ver y cambiarle el estado (el DPO y el SUPERADMIN, siempre). Va por la UI; la API se usa solo para los rechazos (403 / 409).
// Tests 1-6: ciclo de vida en serie sobre ARCO-E2E-01 (cada uno parte del estado que dejó el anterior).
// Tests 7-10: casos independientes sobre otras solicitudes de datos-arco.sql.
import { expect, test, type Page } from "@playwright/test";
import { contextoConRol, cookieSesion, llamarApi } from "./helpers";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";

// Operativos de prepare-db.ts, con el nombre que muestran el selector, la bandeja y el detalle.
const OPE = { id: "USR-E2E-OPE", nombre: "Operativo E2E" };
const OP2 = { id: "USR-E2E-OP2", nombre: "Operativo Dos E2E" };

// Solicitudes de datos-arco.sql (sin responsable al empezar la corrida; prepare-db la reinicia).
const SOL_FLUJO = "SOL-E2E-REC-1"; // ARCO-E2E-01, Recibida: tests 1-6
const SOL_NEGATIVOS = "SOL-E2E-REC-2"; // ARCO-E2E-02, Recibida: test 8
const SOL_EN_PROCESO = "SOL-E2E-PROC-1"; // ARCO-E2E-03, En revisión: test 7
const SOL_TOMADA = "SOL-E2E-TOMADA"; // ARCO-E2E-04, Recibida: test 10
const SOL_CERRADA = "SOL-E2E-CERRADA"; // ARCO-E2E-07, Cerrada: test 9

// Línea de gestión del detalle: "Responsable asignado: <nombre>" o "Sin responsable asignado".
const lineaResponsable = (page: Page) => page.locator("p").filter({ hasText: /Responsable asignado:|Sin responsable asignado/ });
const selector = (page: Page) => page.getByLabel("Responsable", { exact: true });
const botonAsignar = (page: Page) => page.getByRole("button", { name: "Asignar", exact: true });
// Encabezado de los controles de cambio de estado: solo lo ve quien puede cambiar el estado.
const accionesEstado = (page: Page) => page.getByRole("heading", { name: "Acciones disponibles", exact: true });
// Un OPERATIVO solo ve las solicitudes que tiene asignadas: las demás le responden 404 (página por defecto de Next).
const NO_ENCONTRADA = "This page could not be found.";
async function esperar404(page: Page, id: string) {
  const r = await page.goto(`/panel/arco/${id}`);
  expect(r?.status()).toBe(404);
}
const filaDe = (page: Page, caso: string) => page.getByRole("row").filter({ hasText: caso });

// DPO o SUPERADMIN: elige una opción del selector ("Sin responsable" incluida) y pulsa Asignar.
async function asignar(page: Page, opcion: string) {
  await selector(page).selectOption({ label: opcion });
  await botonAsignar(page).click();
}

test.describe.serial("responsable en ARCO-E2E-01 (ciclo de vida)", () => {
  test("1. el DPO asigna un operativo y la bandeja y el detalle lo muestran", async ({ browser }) => {
    const { ctx, page } = await contextoConRol(browser, "DPO", BASE);
    try {
      await page.goto(`/panel/arco/${SOL_FLUJO}`);
      await expect(lineaResponsable(page)).toHaveText("Sin responsable asignado");
      await asignar(page, OPE.nombre);
      await expect(lineaResponsable(page)).toHaveText(`Responsable asignado: ${OPE.nombre}`);

      await page.goto("/panel/arco");
      await expect(page.getByRole("columnheader", { name: "Responsable", exact: true })).toBeVisible();
      await expect(filaDe(page, "ARCO-E2E-01").locator('[data-label="Responsable"]')).toHaveText(OPE.nombre);
    } finally {
      await ctx.close();
    }
  });

  test("2. OPERATIVO2, que no es el responsable, no la ve ni puede cambiar su estado", async ({ browser, request }) => {
    const { ctx, page } = await contextoConRol(browser, "OPERATIVO2", BASE);
    try {
      await esperar404(page, SOL_FLUJO);
      await page.goto("/panel/arco");
      await expect(filaDe(page, "ARCO-E2E-01")).toHaveCount(0);

      // La API lo rechaza también: ocultar los controles no basta.
      const cookie = await cookieSesion(page);
      const cambio = await llamarApi(request, "PATCH", `${BASE}/api/v1/arco/${SOL_FLUJO}/estado`, cookie, { a: "EN_PROCESO", desde: "RECIBIDA" });
      expect(cambio.status()).toBe(409);
      expect(await cambio.json()).toMatchObject({ error: "Esta solicitud está asignada a otro responsable" });
    } finally {
      await ctx.close();
    }
  });

  test("3. el responsable cambia el estado sin tomar la solicitud", async ({ browser }) => {
    const { ctx, page } = await contextoConRol(browser, "OPERATIVO", BASE);
    try {
      await page.goto(`/panel/arco/${SOL_FLUJO}`);
      await expect(accionesEstado(page)).toBeVisible();

      await page.getByRole("button", { name: "Pasar a revisión", exact: true }).click();
      await expect(page.locator(".encabezado-arco").getByText("En revisión", { exact: true })).toBeVisible();
      // Cambiar de estado no quita la asignación: sigue siendo el responsable.
      await expect(lineaResponsable(page)).toHaveText(`Responsable asignado: ${OPE.nombre}`);
      await expect(accionesEstado(page)).toBeVisible();
    } finally {
      await ctx.close();
    }
  });

  test("4. con el responsable en revisión, OPERATIVO2 sigue sin poder cambiar el estado", async ({ browser, request }) => {
    const { ctx, page } = await contextoConRol(browser, "OPERATIVO2", BASE);
    try {
      await esperar404(page, SOL_FLUJO);

      const cookie = await cookieSesion(page);
      const cambio = await llamarApi(request, "PATCH", `${BASE}/api/v1/arco/${SOL_FLUJO}/estado`, cookie, { a: "RESPONDIDA", justificativo: "Intento E2E", desde: "EN_PROCESO" });
      expect(cambio.status()).toBe(409);

      // Tampoco puede consultar su estado.
      const estado = await llamarApi(request, "GET", `${BASE}/api/v1/arco/${SOL_FLUJO}/activo`, cookie);
      expect(estado.status()).toBe(404);
    } finally {
      await ctx.close();
    }
  });

  test("5. reasignar a OPERATIVO2: el detalle abierto de OPERATIVO pasa a 404 solo y OPERATIVO2 la ve", async ({ browser }) => {
    // Ventanas abiertas antes de reasignar: el responsable anterior, el nuevo y el DPO.
    const anterior = await contextoConRol(browser, "OPERATIVO", BASE);
    const nuevo = await contextoConRol(browser, "OPERATIVO2", BASE);
    const dpo = await contextoConRol(browser, "DPO", BASE);
    try {
      await anterior.page.goto(`/panel/arco/${SOL_FLUJO}`);
      await expect(accionesEstado(anterior.page)).toBeVisible();
      await esperar404(nuevo.page, SOL_FLUJO);

      await dpo.page.goto(`/panel/arco/${SOL_FLUJO}`);
      await asignar(dpo.page, OP2.nombre);
      await expect(lineaResponsable(dpo.page)).toHaveText(`Responsable asignado: ${OP2.nombre}`);

      // Sin recargar: el sondeo (~8 s) recibe 404 y recarga el detalle. Por eso el plazo es mayor que el de expect.
      await expect(anterior.page.getByRole("heading", { name: NO_ENCONTRADA })).toBeVisible({ timeout: 20_000 });
      await expect(accionesEstado(anterior.page)).toHaveCount(0);
      await nuevo.page.reload();
      await expect(accionesEstado(nuevo.page)).toBeVisible();

      // En la bandeja, la solicitud figura con el nuevo responsable.
      await dpo.page.goto("/panel/arco");
      await expect(filaDe(dpo.page, "ARCO-E2E-01").locator('[data-label="Responsable"]')).toHaveText(OP2.nombre);
    } finally {
      await anterior.ctx.close();
      await nuevo.ctx.close();
      await dpo.ctx.close();
    }
  });

  test("6. el DPO quita el responsable: el detalle abierto del responsable se actualiza solo", async ({ browser }) => {
    // OPERATIVO2 es ahora el responsable. Después el DPO quita el responsable.
    const responsable = await contextoConRol(browser, "OPERATIVO2", BASE);
    const dpo = await contextoConRol(browser, "DPO", BASE);
    try {
      await responsable.page.goto(`/panel/arco/${SOL_FLUJO}`);
      await expect(accionesEstado(responsable.page)).toBeVisible();

      await dpo.page.goto(`/panel/arco/${SOL_FLUJO}`);
      await asignar(dpo.page, "Sin responsable");
      await expect(lineaResponsable(dpo.page)).toHaveText("Sin responsable asignado");

      // Sin recargar: sin responsable, el operativo deja de verla (solo el DPO y el SUPERADMIN la gestionan).
      await expect(responsable.page.getByRole("heading", { name: NO_ENCONTRADA })).toBeVisible({ timeout: 20_000 });
      await expect(accionesEstado(responsable.page)).toHaveCount(0);

      await dpo.page.goto("/panel/arco");
      await expect(filaDe(dpo.page, "ARCO-E2E-01").locator('[data-label="Responsable"]')).toHaveText("—");
    } finally {
      await responsable.ctx.close();
      await dpo.ctx.close();
    }
  });
});

test("7. el SUPERADMIN también puede asignar responsable", async ({ browser }) => {
  const { ctx, page } = await contextoConRol(browser, "SUPERADMIN", BASE);
  try {
    await page.goto(`/panel/arco/${SOL_EN_PROCESO}`);
    await expect(lineaResponsable(page)).toHaveText("Sin responsable asignado");
    await asignar(page, OP2.nombre);
    await expect(lineaResponsable(page)).toHaveText(`Responsable asignado: ${OP2.nombre}`);
    // La solicitud sigue abierta: el selector no desaparece.
    await expect(botonAsignar(page)).toBeVisible();
    // Deja la solicitud sin responsable.
    await asignar(page, "Sin responsable");
    await expect(lineaResponsable(page)).toHaveText("Sin responsable asignado");
  } finally {
    await ctx.close();
  }
});

test("8. AUDITOR no ve el selector, OPERATIVO no ve la solicitud y la API rechaza la asignación (403 y 409)", async ({ browser, request }) => {
  const auditor = await contextoConRol(browser, "AUDITOR", BASE);
  const operativo = await contextoConRol(browser, "OPERATIVO", BASE);
  try {
    await auditor.page.goto(`/panel/arco/${SOL_NEGATIVOS}`);
    await expect(lineaResponsable(auditor.page)).toHaveText("Sin responsable asignado");
    await expect(selector(auditor.page)).toHaveCount(0);
    await expect(botonAsignar(auditor.page)).toHaveCount(0);
    await esperar404(operativo.page, SOL_NEGATIVOS);

    const cookieAuditor = await cookieSesion(auditor.page);
    const porAuditor = await llamarApi(request, "PATCH", `${BASE}/api/v1/arco/${SOL_NEGATIVOS}/responsable`, cookieAuditor, { responsable_id: OP2.id });
    expect(porAuditor.status()).toBe(403);

    const cookieOperativo = await cookieSesion(operativo.page);
    const porOperativo = await llamarApi(request, "PATCH", `${BASE}/api/v1/arco/${SOL_NEGATIVOS}/responsable`, cookieOperativo, { responsable_id: OP2.id });
    expect(porOperativo.status()).toBe(409);
    expect(await porOperativo.json()).toMatchObject({ error: "Solo el DPO o un Superadministrador puede asignar responsables" });

    // Ninguno de los dos rechazos dejó un responsable.
    const estado = await llamarApi(request, "GET", `${BASE}/api/v1/arco/${SOL_NEGATIVOS}/activo`, cookieAuditor);
    expect(await estado.json()).toMatchObject({ responsable_id: null });
  } finally {
    await auditor.ctx.close();
    await operativo.ctx.close();
  }
});

test("9. solicitud cerrada: sin selector de responsable y la API responde 409", async ({ browser, request }) => {
  const { ctx, page } = await contextoConRol(browser, "DPO", BASE);
  try {
    await page.goto(`/panel/arco/${SOL_CERRADA}`);
    await expect(page.locator(".encabezado-arco").getByText("Cerrada", { exact: true })).toBeVisible();
    await expect(lineaResponsable(page)).toHaveText("Sin responsable asignado");
    await expect(selector(page)).toHaveCount(0);
    await expect(botonAsignar(page)).toHaveCount(0);

    const cookie = await cookieSesion(page);
    const r = await llamarApi(request, "PATCH", `${BASE}/api/v1/arco/${SOL_CERRADA}/responsable`, cookie, { responsable_id: OPE.id });
    expect(r.status()).toBe(409);
    expect(await r.json()).toMatchObject({ error: "La solicitud está cerrada y no admite cambios de responsable" });
  } finally {
    await ctx.close();
  }
});

test("10. operativo no responsable no ve la solicitud ni en la bandeja ni en el detalle; el responsable ve los controles", async ({ browser }) => {
  const dpo = await contextoConRol(browser, "DPO", BASE);
  const responsable = await contextoConRol(browser, "OPERATIVO", BASE);
  const otro = await contextoConRol(browser, "OPERATIVO2", BASE);
  try {
    await dpo.page.goto(`/panel/arco/${SOL_TOMADA}`);
    await asignar(dpo.page, OPE.nombre);
    await expect(lineaResponsable(dpo.page)).toHaveText(`Responsable asignado: ${OPE.nombre}`);

    await responsable.page.goto(`/panel/arco/${SOL_TOMADA}`);
    await expect(accionesEstado(responsable.page)).toBeVisible();

    await esperar404(otro.page, SOL_TOMADA);
    await otro.page.goto("/panel/arco");
    await expect(filaDe(otro.page, "ARCO-E2E-04")).toHaveCount(0);
    await responsable.page.goto("/panel/arco");
    await expect(filaDe(responsable.page, "ARCO-E2E-04")).toBeVisible();

    // Deja la solicitud sin responsable.
    await asignar(dpo.page, "Sin responsable");
    await expect(lineaResponsable(dpo.page)).toHaveText("Sin responsable asignado");
  } finally {
    await dpo.ctx.close();
    await responsable.ctx.close();
    await otro.ctx.close();
  }
});
