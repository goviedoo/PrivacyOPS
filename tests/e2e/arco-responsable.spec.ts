// Responsable de una solicitud ARCO+: el DPO (o SUPERADMIN) asigna un único operativo, que es el único que puede tomarla
// y cambiarle el estado. Va por la UI; la API se usa solo para los rechazos (403 / 409).
// Tests 1-6: ciclo de vida en serie sobre ARCO-E2E-01 (cada uno parte del estado que dejó el anterior).
// Tests 7-10: casos independientes sobre otras solicitudes de datos-arco.sql.
import { expect, test, type Page } from "@playwright/test";
import { contextoConRol, cookieSesion, llamarApi } from "./helpers";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";

// Operativos de prepare-db.ts, con el nombre que muestran el selector, la bandeja y el detalle.
const OPE = { id: "USR-E2E-OPE", nombre: "Operativo E2E" };
const OP2 = { id: "USR-E2E-OP2", nombre: "Operativo Dos E2E" };

// Solicitudes de datos-arco.sql (libres al empezar la corrida; prepare-db la reinicia).
const SOL_FLUJO = "SOL-E2E-REC-1"; // ARCO-E2E-01, Recibida: tests 1-6
const SOL_NEGATIVOS = "SOL-E2E-REC-2"; // ARCO-E2E-02, Recibida: test 8
const SOL_EN_PROCESO = "SOL-E2E-PROC-1"; // ARCO-E2E-03, En revisión: test 7
const SOL_TOMADA = "SOL-E2E-TOMADA"; // ARCO-E2E-04, Recibida: test 10
const SOL_CERRADA = "SOL-E2E-CERRADA"; // ARCO-E2E-07, Cerrada: test 9

// Línea de gestión del detalle: "Responsable asignado: <nombre>" o "Sin responsable asignado".
const lineaResponsable = (page: Page) => page.locator("p").filter({ hasText: /Responsable asignado:|Sin responsable asignado/ });
const selector = (page: Page) => page.getByLabel("Responsable", { exact: true });
const botonAsignar = (page: Page) => page.getByRole("button", { name: "Asignar", exact: true });
const botonTomar = (page: Page) => page.getByRole("button", { name: "Tomar solicitud", exact: true });
const botonLiberar = (page: Page) => page.getByRole("button", { name: "Liberar solicitud", exact: true });
const avisoAsignadaA = (nombre: string) => `Asignada a ${nombre}. Solo su responsable puede tomarla.`;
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

  test("2. OPERATIVO2, que no es el responsable, no puede tomarla ni cambiar su estado", async ({ browser, request }) => {
    const { ctx, page } = await contextoConRol(browser, "OPERATIVO2", BASE);
    try {
      await page.goto(`/panel/arco/${SOL_FLUJO}`);
      await expect(page.getByText(avisoAsignadaA(OPE.nombre), { exact: true })).toBeVisible();
      await expect(botonTomar(page)).toHaveCount(0);
      await expect(selector(page)).toHaveCount(0);

      // La API lo rechaza también: ocultar el botón no basta.
      const cookie = await cookieSesion(page);
      const toma = await llamarApi(request, "POST", `${BASE}/api/v1/arco/${SOL_FLUJO}/activo`, cookie);
      expect(toma.status()).toBe(409);
      expect(await toma.json()).toMatchObject({ error: "Esta solicitud está asignada a otro responsable" });

      const cambio = await llamarApi(request, "PATCH", `${BASE}/api/v1/arco/${SOL_FLUJO}/estado`, cookie, { a: "EN_PROCESO", desde: "RECIBIDA" });
      expect(cambio.status()).toBe(409);
      expect(await cambio.json()).toMatchObject({ error: "Esta solicitud está asignada a otro responsable" });
    } finally {
      await ctx.close();
    }
  });

  test("3. el responsable toma la solicitud y cambia su estado", async ({ browser }) => {
    const { ctx, page } = await contextoConRol(browser, "OPERATIVO", BASE);
    try {
      await page.goto(`/panel/arco/${SOL_FLUJO}`);
      await botonTomar(page).click();
      await expect(botonLiberar(page)).toBeVisible();

      await page.getByRole("button", { name: "Pasar a revisión", exact: true }).click();
      await expect(page.locator(".encabezado-arco").getByText("En revisión", { exact: true })).toBeVisible();
      // Cambiar de estado no libera la solicitud: sigue tomada por el responsable.
      await expect(botonLiberar(page)).toBeVisible();
    } finally {
      await ctx.close();
    }
  });

  test("4. con la toma del responsable activa, OPERATIVO2 sigue sin poder tomarla ni cambiarla", async ({ browser, request }) => {
    const { ctx, page } = await contextoConRol(browser, "OPERATIVO2", BASE);
    try {
      await page.goto(`/panel/arco/${SOL_FLUJO}`);
      await expect(page.getByRole("heading", { level: 1, name: /ARCO-E2E-01/ })).toBeVisible();
      await expect(botonTomar(page)).toHaveCount(0);

      const cookie = await cookieSesion(page);
      const toma = await llamarApi(request, "POST", `${BASE}/api/v1/arco/${SOL_FLUJO}/activo`, cookie);
      expect(toma.status()).toBe(409);
      const cambio = await llamarApi(request, "PATCH", `${BASE}/api/v1/arco/${SOL_FLUJO}/estado`, cookie, { a: "RESPONDIDA", justificativo: "Intento E2E", desde: "EN_PROCESO" });
      expect(cambio.status()).toBe(409);

      // Los intentos rechazados no cambiaron nada: sigue en revisión, tomada por el responsable.
      const estado = await llamarApi(request, "GET", `${BASE}/api/v1/arco/${SOL_FLUJO}/activo`, cookie);
      expect(await estado.json()).toMatchObject({ activo: true, estado_arco_id: "EN_PROCESO", responsable_id: OPE.id });
    } finally {
      await ctx.close();
    }
  });

  test("5. reasignar a OPERATIVO2 libera la toma de OPERATIVO y su detalle abierto se actualiza solo", async ({ browser }) => {
    // Ventanas abiertas antes de reasignar: el responsable anterior (con la toma), el nuevo y el DPO.
    const anterior = await contextoConRol(browser, "OPERATIVO", BASE);
    const nuevo = await contextoConRol(browser, "OPERATIVO2", BASE);
    const dpo = await contextoConRol(browser, "DPO", BASE);
    try {
      await anterior.page.goto(`/panel/arco/${SOL_FLUJO}`);
      await expect(botonLiberar(anterior.page)).toBeVisible();
      await nuevo.page.goto(`/panel/arco/${SOL_FLUJO}`);
      await expect(botonTomar(nuevo.page)).toHaveCount(0);

      await dpo.page.goto(`/panel/arco/${SOL_FLUJO}`);
      await asignar(dpo.page, OP2.nombre);
      await expect(lineaResponsable(dpo.page)).toHaveText(`Responsable asignado: ${OP2.nombre}`);

      // Sin recargar: el sondeo (~8 s) actualiza las dos ventanas abiertas. Por eso el plazo es mayor que el de expect.
      await expect(anterior.page.getByText(avisoAsignadaA(OP2.nombre), { exact: true })).toBeVisible({ timeout: 20_000 });
      await expect(botonLiberar(anterior.page)).toHaveCount(0);
      await expect(botonTomar(nuevo.page)).toBeVisible({ timeout: 20_000 });

      // En la bandeja, la solicitud figura con el nuevo responsable y libre.
      await dpo.page.goto("/panel/arco");
      const fila = filaDe(dpo.page, "ARCO-E2E-01");
      await expect(fila.locator('[data-label="Responsable"]')).toHaveText(OP2.nombre);
      await expect(fila.locator('[data-label="Gestión"]')).toHaveText("Disponible");
    } finally {
      await anterior.ctx.close();
      await nuevo.ctx.close();
      await dpo.ctx.close();
    }
  });

  test("6. el DPO quita el responsable: se libera la toma y el detalle abierto se actualiza solo", async ({ browser }) => {
    // OPERATIVO2 es ahora el responsable: toma la solicitud. Después el DPO quita el responsable.
    const responsable = await contextoConRol(browser, "OPERATIVO2", BASE);
    const dpo = await contextoConRol(browser, "DPO", BASE);
    try {
      await responsable.page.goto(`/panel/arco/${SOL_FLUJO}`);
      await botonTomar(responsable.page).click();
      await expect(botonLiberar(responsable.page)).toBeVisible();

      await dpo.page.goto(`/panel/arco/${SOL_FLUJO}`);
      await asignar(dpo.page, "Sin responsable");
      await expect(lineaResponsable(dpo.page)).toHaveText("Sin responsable asignado");

      // Sin recargar: sin responsable se libera la toma y cualquier operativo puede tomarla.
      await expect(botonTomar(responsable.page)).toBeVisible({ timeout: 20_000 });
      await expect(botonLiberar(responsable.page)).toHaveCount(0);

      await dpo.page.goto("/panel/arco");
      const fila = filaDe(dpo.page, "ARCO-E2E-01");
      await expect(fila.locator('[data-label="Responsable"]')).toHaveText("—");
      await expect(fila.locator('[data-label="Gestión"]')).toHaveText("Disponible");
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
    // Deja la solicitud libre: el spec de seguridad (I8) necesita PROC-1 sin responsable.
    await asignar(page, "Sin responsable");
    await expect(lineaResponsable(page)).toHaveText("Sin responsable asignado");
  } finally {
    await ctx.close();
  }
});

test("8. AUDITOR y OPERATIVO no ven el selector y la API rechaza la asignación (403 y 409)", async ({ browser, request }) => {
  const auditor = await contextoConRol(browser, "AUDITOR", BASE);
  const operativo = await contextoConRol(browser, "OPERATIVO", BASE);
  try {
    for (const page of [auditor.page, operativo.page]) {
      await page.goto(`/panel/arco/${SOL_NEGATIVOS}`);
      await expect(lineaResponsable(page)).toHaveText("Sin responsable asignado");
      await expect(selector(page)).toHaveCount(0);
      await expect(botonAsignar(page)).toHaveCount(0);
    }

    const cookieAuditor = await cookieSesion(auditor.page);
    const porAuditor = await llamarApi(request, "PATCH", `${BASE}/api/v1/arco/${SOL_NEGATIVOS}/responsable`, cookieAuditor, { responsable_id: OP2.id });
    expect(porAuditor.status()).toBe(403);

    const cookieOperativo = await cookieSesion(operativo.page);
    const porOperativo = await llamarApi(request, "PATCH", `${BASE}/api/v1/arco/${SOL_NEGATIVOS}/responsable`, cookieOperativo, { responsable_id: OP2.id });
    expect(porOperativo.status()).toBe(409);
    expect(await porOperativo.json()).toMatchObject({ error: "Solo el DPO o un Superadministrador puede asignar responsables" });

    // Ninguno de los dos rechazos dejó un responsable.
    const estado = await llamarApi(request, "GET", `${BASE}/api/v1/arco/${SOL_NEGATIVOS}/activo`, cookieOperativo);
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

test("10. operativo no responsable con la toma del responsable ve 'Asignada a…' en el detalle", async ({ browser }) => {
  const dpo = await contextoConRol(browser, "DPO", BASE);
  const responsable = await contextoConRol(browser, "OPERATIVO", BASE);
  const otro = await contextoConRol(browser, "OPERATIVO2", BASE);
  try {
    await dpo.page.goto(`/panel/arco/${SOL_TOMADA}`);
    await asignar(dpo.page, OPE.nombre);
    await expect(lineaResponsable(dpo.page)).toHaveText(`Responsable asignado: ${OPE.nombre}`);

    await responsable.page.goto(`/panel/arco/${SOL_TOMADA}`);
    await botonTomar(responsable.page).click();
    await expect(botonLiberar(responsable.page)).toBeVisible();

    await otro.page.goto(`/panel/arco/${SOL_TOMADA}`);
    await expect(otro.page.getByRole("heading", { level: 1, name: /ARCO-E2E-04/ })).toBeVisible();
    await expect(otro.page.getByText(avisoAsignadaA(OPE.nombre), { exact: true })).toBeVisible();

    // Deja la solicitud libre, como la espera el spec de seguridad (L3).
    await asignar(dpo.page, "Sin responsable");
    await expect(lineaResponsable(dpo.page)).toHaveText("Sin responsable asignado");
  } finally {
    await dpo.ctx.close();
    await responsable.ctx.close();
    await otro.ctx.close();
  }
});
