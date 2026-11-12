// Ejecuta un script SQL (db/01-schema.sql o db/02-seed.sql) sobre DATABASE_URL.
// Uso: npx tsx --env-file=.env scripts/apply-sql.ts db/01-schema.sql
// Los scripts no contienen triggers (ver db-triggers.ts), así que se pueden enviar en un solo lote.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import mysql from "mysql2/promise";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL no definida");
  const archivo = process.argv[2];
  if (!archivo) throw new Error("Indica el archivo SQL, por ejemplo db/01-schema.sql");

  const sql = readFileSync(join(process.cwd(), archivo), "utf8");
  const conn = await mysql.createConnection({ uri: url, multipleStatements: true });
  try {
    await conn.query(sql);
    console.log(`aplicado: ${archivo}`);
  } finally {
    await conn.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
