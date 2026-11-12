// Instala los triggers de reglas de negocio (src/lib/db-triggers.ts). Correr después de db/01-schema.sql.
import { aplicarTriggers } from "../src/lib/db-triggers";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL no definida");
aplicarTriggers(url).then(() => console.log("triggers instalados"));
