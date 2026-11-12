// Usuario administrador de desarrollo. Sólo se crea si no existe: no pisa una contraseña cambiada.
import { hash } from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL ?? "admin@rat.local";
  const password = process.env.ADMIN_PASSWORD ?? "admin1234";
  const nombre = process.env.ADMIN_NOMBRE ?? "Administrador";
  const passwordHash = await hash(password, 12);
  const u = await prisma.usuario.upsert({
    where: { email },
    create: { email, nombre, passwordHash, rol: "ADMIN" },
    update: {},
  });
  console.log(`admin: ${u.email} (id ${u.id})`);
}

main().finally(() => prisma.$disconnect());
