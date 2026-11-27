// Regresión de RAT y ARCO+ por rol: AUDITOR gestiona RAT y consulta ARCO+; OPERATIVO gestiona ARCO+ y no ve RAT.
import { expect, test } from "@playwright/test";
import { cookieSesion, llamarApi, loginUI } from "./helpers";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";

test.describe("AUDITOR · RAT y ARCO+", () => {
  test.beforeEach(async ({ page }) => loginUI(page, "AUDITOR"));

  test("el listado de RAT carga y ofrece Nuevo RAT", async ({ page }) => {
    await page.getByRole("link", { name: "Registro de tratamientos" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Registro de tratamientos (RAT)" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Nuevo RAT/ })).toBeVisible();
  });

  test("el formulario de nuevo RAT es accesible (no denegado)", async ({ page }) => {
    await page.goto("/panel/rat/nuevo");
    await expect(page.getByRole("heading", { level: 1, name: "Nuevo RAT" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Acceso denegado" })).toHaveCount(0);
  });

  test("la API de RAT acepta el permiso de gestión (no 403)", async ({ page, request }) => {
    const cookie = await cookieSesion(page);
    const r = await llamarApi(request, "POST", `${BASE}/api/v1/rat`, cookie, {});
    expect(r.status()).not.toBe(403);
    expect(r.status()).toBeGreaterThanOrEqual(400); // cuerpo vacío: validación, no creación
  });

  test("ARCO+ es consulta: lista visible y no permite crear", async ({ page }) => {
    await page.getByRole("navigation").getByRole("link", { name: "Solicitudes ARCO+", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Solicitudes ARCO+" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cola de solicitudes" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Nuevo/ })).toHaveCount(0);
  });
});

test.describe("OPERATIVO · ARCO+ y sin RAT", () => {
  test.beforeEach(async ({ page }) => loginUI(page, "OPERATIVO"));

  test("gestiona ARCO+: la cola carga", async ({ page }) => {
    await page.getByRole("navigation").getByRole("link", { name: "Solicitudes ARCO+", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Solicitudes ARCO+" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cola de solicitudes" })).toBeVisible();
  });

  test("no ve RAT en la navegación y su listado queda denegado", async ({ page }) => {
    await expect(page.getByRole("navigation").getByRole("link", { name: "Registro de tratamientos" })).toHaveCount(0);
    await page.goto("/panel/rat");
    await expect(page.getByRole("heading", { name: "Acceso denegado" })).toBeVisible();
    await expect(page.getByText("Tratamientos registrados")).toHaveCount(0);
  });

  test("la API de RAT responde 403 a OPERATIVO", async ({ page, request }) => {
    const cookie = await cookieSesion(page);
    const r = await llamarApi(request, "GET", `${BASE}/api/v1/rat`, cookie);
    expect(r.status()).toBe(403);
  });
});

test.describe("AUDITOR · no gestiona ARCO+ (negativo)", () => {
  test("la API de ARCO+ rechaza la creación/cambio de estado a AUDITOR", async ({ page, request }) => {
    await loginUI(page, "AUDITOR");
    const cookie = await cookieSesion(page);
    const r = await llamarApi(request, "PATCH", `${BASE}/api/v1/arco/SOL-INEXISTENTE/estado`, cookie, { estado: "X" });
    expect(r.status()).toBe(403);
  });
});
