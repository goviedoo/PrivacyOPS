// Carga o actualiza titulares desde un CSV (cabecera: rut,nombre_completo,correo_titular).
// Uso: pnpm titulares:cargar ruta/titulares.csv
// Es el único camino para dar de alta titulares: el formulario público sólo acepta datos ya cargados (HU-06).
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { normalizarRut, rutValido } from "../src/modules/arco/rut";

const prisma = new PrismaClient();

// Separa por coma. Sin comillas: los nombres y correos no deben contener comas.
function leerFilas(ruta: string) {
  const [cabecera, ...lineas] = readFileSync(ruta, "utf8").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (cabecera?.trim() !== "rut,nombre_completo,correo_titular") {
    throw new Error("La cabecera debe ser: rut,nombre_completo,correo_titular");
  }
  return lineas.map((linea, i) => {
    const [rut, nombre_completo, correo_titular] = linea.split(",").map((c) => c.trim());
    return { linea: i + 2, rut, nombre_completo, correo_titular };
  });
}

async function main() {
  const ruta = process.argv.slice(2).find((a) => a !== "--");
  if (!ruta) throw new Error("Indica la ruta del CSV: pnpm titulares:cargar titulares.csv");

  // Primero se valida todo el archivo; si hay errores no se escribe ninguna fila.
  const errores: string[] = [];
  const validas: { rut: string; nombre_completo: string; correo_titular: string }[] = [];
  for (const f of leerFilas(ruta)) {
    const rut = normalizarRut(f.rut);
    if (!rut || !rutValido(rut)) {
      errores.push(`línea ${f.linea}: RUT no válido`);
    } else if (f.nombre_completo.split(/\s+/).length < 2 || !f.correo_titular.includes("@")) {
      errores.push(`línea ${f.linea}: nombre (nombre y apellido) o correo no válido`);
    } else {
      validas.push({ rut, nombre_completo: f.nombre_completo.replace(/\s+/g, " "), correo_titular: f.correo_titular.toLowerCase() });
    }
  }
  if (errores.length) {
    console.error(`Sin cambios: corrige el archivo.\n${errores.join("\n")}`);
    process.exitCode = 1;
    return;
  }

  for (const { rut, ...datos } of validas) {
    await prisma.titulares.upsert({
      where: { rut },
      create: { titulares_id: `TIT-${randomUUID().slice(0, 8)}`, rut, ...datos },
      update: datos,
    });
  }
  console.log(`Titulares cargados o actualizados: ${validas.length}`);
}

main().finally(() => prisma.$disconnect());
