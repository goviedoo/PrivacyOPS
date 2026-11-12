import { aplicarTriggers } from "../src/lib/db-triggers";

// Los triggers de licitud no los crea Prisma (ver src/lib/db-triggers.ts). Se reinstalan en cada corrida,
// así un `prisma migrate reset` sobre la base de pruebas no deja la BD sin reglas.
export default async function setup() {
  await aplicarTriggers(process.env.TEST_DATABASE_URL ?? "mysql://rat:rat@127.0.0.1:3306/rat_test");
}
