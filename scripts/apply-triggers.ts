// Instala los triggers de licitud (src/lib/db-triggers.ts). Correr después de `prisma migrate deploy`.
import { aplicarTriggers } from "../src/lib/db-triggers";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL no definida");
aplicarTriggers(url).then(() => console.log("triggers de licitud instalados"));
