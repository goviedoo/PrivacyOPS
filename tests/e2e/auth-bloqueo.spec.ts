// Límite de intentos de login (3 fallos -> bloqueo de 15 min por cuenta). Cuenta dedicada, de correo único.
import { hash } from "bcryptjs";
import { expect, test } from "@playwright/test";
import mysql from "mysql2/promise";
import { e2eEnv } from "./helpers";

const PASS = "Clave-Bloqueo-E2E-2026";
const MALA = "ClaveErronea-2026";
const sufijo = `${Date.now()}`;
const CORREO = `bloqueo.${sufijo}@test.local`;
const ID = `USR-BLQ-${sufijo}`;
const MSG_BLOQUEO = "Demasiados intentos fallidos. Inténtalo de nuevo en 15 minutos.";

// Se crea la cuenta directamente en la BD e2e (la misma que usa el servidor de pruebas); nunca la de desarrollo.
async function conexion() {
  return mysql.createConnection({ uri: e2eEnv().E2E_DATABASE_URL, multipleStatements: false });
}

test.beforeAll(async () => {
  const conn = await conexion();
  try {
    await conn.query(
      "INSERT INTO usuario_administrador (usuario_id, tipo_rol, correo_electronico, password_hash, nombre, activo, version_sesion) VALUES (?, 'AUDITOR', ?, ?, 'Bloqueo E2E', TRUE, 0)",
      [ID, CORREO, await hash(PASS, 4)],
    );
  } finally {
    await conn.end();
  }
});

test.afterAll(async () => {
  const conn = await conexion();
  try {
    await conn.query("UPDATE usuario_administrador SET bloqueado_hasta = NULL, intentos_fallidos = 0 WHERE usuario_id = ?", [ID]);
  } finally {
    await conn.end();
  }
});

async function intentar(page: import("@playwright/test").Page, password: string) {
  await page.getByLabel("Correo electrónico").fill(CORREO);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
}

test.describe("HU-01 · límite de intentos de login", () => {
  test("tres contraseñas malas: el cuarto intento muestra el bloqueo, aunque la contraseña sea la buena", async ({ page }) => {
    await page.goto("/login");
    for (let i = 0; i < 3; i++) {
      await intentar(page, MALA);
      await expect(page.getByRole("alert").filter({ hasText: "Credenciales inválidas" })).toBeVisible();
    }
    await intentar(page, MALA);
    await expect(page.getByRole("alert").filter({ hasText: MSG_BLOQUEO })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);

    // Cuenta bloqueada: la contraseña buena tampoco entra, y se responde con el mismo bloqueo.
    await intentar(page, PASS);
    await expect(page.getByRole("alert").filter({ hasText: MSG_BLOQUEO })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);

    const conn = await conexion();
    try {
      const [filas] = await conn.query<mysql.RowDataPacket[]>("SELECT bloqueado_hasta FROM usuario_administrador WHERE usuario_id = ?", [ID]);
      expect(filas[0].bloqueado_hasta).not.toBeNull();
    } finally {
      await conn.end();
    }
  });

  test("bloqueo caducado: la contraseña buena vuelve a entrar", async ({ page }) => {
    // No se esperan 15 minutos: se fija bloqueado_hasta en el pasado por SQL (equivale a que caduque).
    const conn = await conexion();
    try {
      await conn.query("UPDATE usuario_administrador SET bloqueado_hasta = UTC_TIMESTAMP(3) - INTERVAL 1 MINUTE WHERE usuario_id = ?", [ID]);
    } finally {
      await conn.end();
    }
    await page.goto("/login");
    await intentar(page, PASS);
    await expect(page).toHaveURL(/\/panel$/);
  });
});
