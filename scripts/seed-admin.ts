// Usuario administrador de desarrollo. Sólo se crea si no existe: no pisa una contraseña cambiada.
import { hash } from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const correo = process.env.ADMIN_EMAIL ?? "admin@rat.local";
  const password = process.env.ADMIN_PASSWORD ?? "admin1234";
  const passwordHash = await hash(password, 12);
  const u = await prisma.usuario_administrador.upsert({
    where: { correo_electronico: correo },
    create: { usuario_id: "USR-ADMIN", correo_electronico: correo, tipo_rol: "OPERATIVO", password_hash: passwordHash },
    update: {},
  });
  console.log(`admin: ${u.correo_electronico} (id ${u.usuario_id})`);
}

main().finally(() => prisma.$disconnect());
