import { readFileSync } from "node:fs";
import { join } from "node:path";
import mysql from "mysql2/promise";
import { aplicarTriggers } from "../src/lib/db-triggers";

// Reconstruye la base de pruebas en cada corrida: vacía tablas y vistas (la BD y sus privilegios se conservan),
// aplica db/01-schema.sql y db/02-seed.sql, e instala los triggers de licitud (src/lib/db-triggers.ts).
const url = process.env.TEST_DATABASE_URL ?? "mysql://rat:rat@127.0.0.1:3306/rat_test";

export default async function setup() {
  const conn = await mysql.createConnection({ uri: url, multipleStatements: true });
  try {
    const [rows] = await conn.query<{ n: string; t: string }[] & import("mysql2").RowDataPacket[]>(
      "SELECT table_name AS n, table_type AS t FROM information_schema.tables WHERE table_schema = DATABASE()",
    );
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    for (const r of rows) {
      await conn.query(`DROP ${r.t === "VIEW" ? "VIEW" : "TABLE"} IF EXISTS \`${r.n}\``);
    }
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
    await conn.query(readFileSync(join(process.cwd(), "db/01-schema.sql"), "utf8"));
    await conn.query(readFileSync(join(process.cwd(), "db/02-seed.sql"), "utf8"));
  } finally {
    await conn.end();
  }
  await aplicarTriggers(url);
}
