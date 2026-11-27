// Prepara la base de pruebas e2e: vacía tablas y vistas, aplica db/01-schema.sql, db/02-seed.sql,
// instala triggers y crea tres cuentas (SUPERADMIN, AUDITOR, OPERATIVO) más dos auxiliares para mutaciones.
// Las credenciales se escriben en tests/e2e/.env.e2e (ignorado por git). Nunca se imprimen.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hash } from "bcryptjs";
import mysql from "mysql2/promise";
import { aplicarTriggers } from "../../src/lib/db-triggers";

// E2E_ENV_FILE permite corridas paralelas aisladas (una BD, un puerto y un archivo de credenciales por corrida).
export const ARCHIVO_ENV_E2E = process.env.E2E_ENV_FILE ?? join(__dirname, ".env.e2e");
const URL_E2E = process.env.E2E_DATABASE_URL ?? "mysql://rat:rat@127.0.0.1:3306/rat_test";

// Cuentas de prueba. Correos en el dominio .test.local (reservado, nunca real).
export const CUENTAS_E2E = [
  { clave: "SUPERADMIN", id: "USR-E2E-SUP", rol: "SUPERADMIN", correo: "superadmin.e2e@test.local", nombre: "Superadmin E2E" },
  { clave: "AUDITOR", id: "USR-E2E-AUD", rol: "AUDITOR", correo: "auditor.e2e@test.local", nombre: "Auditor E2E" },
  { clave: "OPERATIVO", id: "USR-E2E-OPE", rol: "OPERATIVO", correo: "operativo.e2e@test.local", nombre: "Operativo E2E" },
  { clave: "DPO", id: "USR-E2E-DPO", rol: "DPO", correo: "dpo.e2e@test.local", nombre: "DPO E2E" },
  { clave: "OPERATIVO2", id: "USR-E2E-OP2", rol: "OPERATIVO", correo: "operativo2.e2e@test.local", nombre: "Operativo Dos E2E" },
  // Auxiliares: se mutan en los tests (edición, cambio de rol, desactivación, sesión revocada).
  { clave: "GESTIONADO", id: "USR-E2E-GES", rol: "OPERATIVO", correo: "gestionado.e2e@test.local", nombre: "Usuario Gestionado E2E" },
  { clave: "REVOCABLE", id: "USR-E2E-REV", rol: "OPERATIVO", correo: "revocable.e2e@test.local", nombre: "Sesion Revocable E2E" },
  { clave: "CAMBIOROL", id: "USR-E2E-CRL", rol: "OPERATIVO", correo: "cambiorol.e2e@test.local", nombre: "Cambio Rol E2E" },
];

export async function prepararBaseE2E() {
  const nombreBd = new URL(URL_E2E).pathname.replace("/", "");
  if (nombreBd === "rat") throw new Error("Negado: la base de pruebas no puede ser la de desarrollo `rat`");

  const conn = await mysql.createConnection({ uri: URL_E2E, multipleStatements: true });
  try {
    const [tablas] = await conn.query<mysql.RowDataPacket[]>(
      "SELECT table_name AS n, table_type AS t FROM information_schema.tables WHERE table_schema = DATABASE()",
    );
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    for (const r of tablas) await conn.query(`DROP ${r.t === "VIEW" ? "VIEW" : "TABLE"} IF EXISTS \`${r.n}\``);
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
    const fs = await import("node:fs");
    await conn.query(fs.readFileSync(join(process.cwd(), "db/01-schema.sql"), "utf8"));
    await conn.query(fs.readFileSync(join(process.cwd(), "db/02-seed.sql"), "utf8"));

    // Contraseña compartida, aleatoria, con letra y número (política HU-03). Solo vive en .env.e2e.
    const password = `Ea${randomBytes(12).toString("base64url")}7x`;
    const passwordHash = await hash(password, 12);
    for (const c of CUENTAS_E2E) {
      await conn.query(
        "INSERT INTO usuario_administrador (usuario_id, tipo_rol, correo_electronico, password_hash, nombre, activo, version_sesion) VALUES (?, ?, ?, ?, ?, TRUE, 0)",
        [c.id, c.rol, c.correo, passwordHash, c.nombre],
      );
    }

    // Titular y solicitudes ARCO+ de prueba (dependen de las cuentas: usuario_activo_id).
    await conn.query(fs.readFileSync(join(__dirname, "datos-arco.sql"), "utf8"));

    // El secreto de sesión se conserva entre corridas: la app en marcha lo usa para verificar tokens.
    const previo = existsSync(ARCHIVO_ENV_E2E) ? readFileSync(ARCHIVO_ENV_E2E, "utf8").match(/^SESSION_SECRET=(.+)$/m)?.[1] : undefined;
    const lineas = [
      "# Generado por tests/e2e/prepare-db.ts. No versionar.",
      `E2E_DATABASE_URL=${URL_E2E}`,
      `SESSION_SECRET=${previo ?? randomBytes(32).toString("hex")}`,
      `E2E_PASSWORD=${password}`,
      ...CUENTAS_E2E.map((c) => `E2E_${c.clave}_EMAIL=${c.correo}`),
    ];
    writeFileSync(ARCHIVO_ENV_E2E, lineas.join("\n") + "\n", { mode: 0o600 });
  } finally {
    await conn.end();
  }
  await aplicarTriggers(URL_E2E);
}

if (process.argv[1]?.endsWith("prepare-db.ts")) {
  prepararBaseE2E().then(() => console.log(`base e2e preparada (${ARCHIVO_ENV_E2E})`)).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
