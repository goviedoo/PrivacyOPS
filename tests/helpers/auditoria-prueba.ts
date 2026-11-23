import mysql from "mysql2/promise";
import { TRIGGERS_AUDITORIA } from "../../src/lib/db-triggers";

// Solo para la BD de pruebas: los tests de integración reinician la auditoría entre casos.
// Los triggers de inmutabilidad impiden DELETE, así que se quitan, se vacía la tabla y se reinstalan.
export async function vaciarAuditoriaDePrueba(url: string = process.env.DATABASE_URL ?? "") {
  if (!/_test$/.test(new URL(url).pathname)) throw new Error("vaciarAuditoriaDePrueba: solo sobre una BD de pruebas (*_test)");
  const conn = await mysql.createConnection({ uri: url, multipleStatements: false });
  try {
    await conn.query("DROP TRIGGER IF EXISTS trg_auditoria_inmutable_bu");
    await conn.query("DROP TRIGGER IF EXISTS trg_auditoria_inmutable_bd");
    await conn.query("DELETE FROM auditoria");
    for (const sql of TRIGGERS_AUDITORIA.filter((s) => s.startsWith("CREATE"))) await conn.query(sql);
  } finally {
    await conn.end();
  }
}
