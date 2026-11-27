import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hash } from "bcryptjs";
import { expect, type APIRequestContext, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { jwtVerify, SignJWT } from "jose";
import mysql from "mysql2/promise";

export type Rol = "SUPERADMIN" | "DPO" | "AUDITOR" | "OPERATIVO";
export type Clave = "SUPERADMIN" | "DPO" | "AUDITOR" | "OPERATIVO" | "OPERATIVO2" | "GESTIONADO" | "REVOCABLE" | "CAMBIOROL";

// Cuentas compartidas de prepare-db.ts. Ningún test debe fallar la contraseña en ellas: el límite de
// intentos (3 fallos -> bloqueo 15 min) las dejaría bloqueadas para el resto de la suite.
export const IDS_COMPARTIDOS = ["USR-E2E-SUP", "USR-E2E-DPO", "USR-E2E-OP2", "USR-E2E-AUD", "USR-E2E-OPE", "USR-E2E-GES", "USR-E2E-REV", "USR-E2E-CRL"] as const;

// Lee tests/e2e/.env.e2e en cada llamada (lo escribe prepare-db en globalSetup).
export function e2eEnv(): Record<string, string> {
  const txt = readFileSync(process.env.E2E_ENV_FILE ?? join(__dirname, ".env.e2e"), "utf8");
  const out: Record<string, string> = {};
  for (const l of txt.split("\n")) {
    const i = l.indexOf("=");
    if (l.startsWith("#") || i < 0) continue;
    out[l.slice(0, i)] = l.slice(i + 1);
  }
  return out;
}

export function correo(c: Clave): string {
  return e2eEnv()[`E2E_${c}_EMAIL`];
}

export function password(): string {
  return e2eEnv().E2E_PASSWORD;
}

// Inicia sesión por la UI y espera la vista inicial del panel.
export async function loginUI(page: Page, c: Clave) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(correo(c));
  await page.getByLabel("Contraseña", { exact: true }).fill(password());
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page).toHaveURL(/\/panel$/);
  await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
}

// Contexto de navegador nuevo con sesión iniciada (aislado: cookies propias).
export async function contextoConRol(browser: Browser, c: Clave, baseURL: string): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ baseURL, locale: "es-CL" });
  const page = await ctx.newPage();
  await loginUI(page, c);
  return { ctx, page };
}

// Cookie de sesión de la página (para llamadas directas a la API con el mismo rol).
export async function cookieSesion(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  const c = cookies.find((x) => x.name === "rat_session");
  if (!c) throw new Error("No hay cookie rat_session");
  return `rat_session=${c.value}`;
}

export async function llamarApi(request: APIRequestContext, metodo: "GET" | "POST" | "PATCH" | "DELETE", ruta: string, cookie?: string, data?: unknown) {
  return request.fetch(ruta, {
    method: metodo,
    headers: { ...(cookie ? { cookie } : {}), "content-type": "application/json" },
    data: data === undefined ? undefined : JSON.stringify(data),
    failOnStatusCode: false,
  });
}

// Token de sesión caducado, firmado con el mismo secreto de la app, a partir del token real de la página.
export async function tokenExpirado(page: Page): Promise<string> {
  const real = (await page.context().cookies()).find((x) => x.name === "rat_session")!.value;
  const key = new TextEncoder().encode(e2eEnv().SESSION_SECRET);
  const { payload } = await jwtVerify(real, key, { algorithms: ["HS256"] });
  const pasado = Math.floor(Date.now() / 1000) - 3600;
  return new SignJWT({ version: payload.version as number })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(payload.sub))
    .setIssuedAt(pasado - 60)
    .setExpirationTime(pasado)
    .sign(key);
}

// ---------------------------------------------------------------------------------------------
// Cuentas desechables: para cualquier test que falle contraseñas o desactive cuentas. Correo único, @test.local,
// contraseña E2E (la de .env.e2e). Se crean por SQL sobre la BD de pruebas (E2E_DATABASE_URL), nunca la de desarrollo.

async function conexionE2E() {
  return mysql.createConnection({ uri: e2eEnv().E2E_DATABASE_URL, multipleStatements: false });
}

export type CuentaDesechable = { id: string; correo: string; nombre: string };

// coste: rondas bcrypt del hash. 4 (rápido) salvo tests de tiempo de login, que necesitan 12 como en producción.
export async function crearCuentaDesechable(rol: Rol = "OPERATIVO", etiqueta = "desechable", coste = 4): Promise<CuentaDesechable> {
  const token = randomBytes(5).toString("hex");
  const cuenta: CuentaDesechable = {
    id: `USR-DSC-${token}`,
    correo: `${etiqueta}.${Date.now()}.${token}@test.local`,
    nombre: `Cuenta ${etiqueta} ${token}`,
  };
  const conn = await conexionE2E();
  try {
    await conn.query(
      "INSERT INTO usuario_administrador (usuario_id, tipo_rol, correo_electronico, password_hash, nombre, activo, version_sesion) VALUES (?, ?, ?, ?, ?, TRUE, 0)",
      [cuenta.id, rol, cuenta.correo, await hash(password(), coste), cuenta.nombre],
    );
  } finally {
    await conn.end();
  }
  return cuenta;
}

// Pone intentos_fallidos=0 y bloqueado_hasta=NULL en las cuentas indicadas (por defecto, las compartidas).
export async function desbloquearCuentas(ids: readonly string[] = IDS_COMPARTIDOS) {
  const conn = await conexionE2E();
  try {
    await conn.query("UPDATE usuario_administrador SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE usuario_id IN (?)", [[...ids]]);
  } finally {
    await conn.end();
  }
}

export async function fijarActivaCuenta(id: string, activo: boolean) {
  const conn = await conexionE2E();
  try {
    await conn.query("UPDATE usuario_administrador SET activo = ? WHERE usuario_id = ?", [activo, id]);
  } finally {
    await conn.end();
  }
}

// Inicia sesión por la UI con un correo arbitrario (cuenta desechable) y espera la vista inicial.
export async function loginUICorreo(page: Page, correoLogin: string, clave: string = password()) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(correoLogin);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page).toHaveURL(/\/panel$/);
  await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
}

export async function contextoConCorreo(browser: Browser, correoLogin: string, baseURL: string): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ baseURL, locale: "es-CL" });
  const page = await ctx.newPage();
  await loginUICorreo(page, correoLogin);
  return { ctx, page };
}
