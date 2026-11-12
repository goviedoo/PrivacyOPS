// Siembra catálogos y reglas desde scripts/data/catalogos.json (generado por extract-catalogos.py).
// Upsert por clave natural: se puede correr N veces sin duplicar.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { FINALIDAD_BASES } from "../src/modules/rat/licitud-reglas";

type Catalogos = {
  finalidades: { nombre: string; baseSugerida: string; admiteExcepcionSensible: boolean; plazoSugerido: string; nota: string | null }[];
  categoriasDato: { nombre: string; tipo: "PERSONAL" | "ESPECIAL" | "SENSIBLE"; ejemplos: string | null }[];
  categoriasTitular: { nombre: string; vulnerable: boolean }[];
  reglas: { clave: string; valor: number }[];
};

export async function importCatalogos(prisma: PrismaClient) {
  const data: Catalogos = JSON.parse(readFileSync(join(__dirname, "data", "catalogos.json"), "utf8"));

  for (const f of data.finalidades) {
    await prisma.catalogoFinalidad.upsert({ where: { nombre: f.nombre }, create: f, update: f });
  }
  // cat_finalidad_base: bases en orden por finalidad (logica-sugerencia-base-licitud.md §4).
  for (const f of data.finalidades) {
    const bases = FINALIDAD_BASES[f.nombre];
    if (!bases) throw new Error(`Finalidad sin bases definidas: ${f.nombre}`);
    const fila = await prisma.catalogoFinalidad.findUniqueOrThrow({ where: { nombre: f.nombre } });
    await prisma.catalogoFinalidadBase.deleteMany({ where: { finalidadId: fila.id } });
    await prisma.catalogoFinalidadBase.createMany({
      data: bases.map((base, i) => ({ finalidadId: fila.id, base, orden: i + 1 })),
    });
  }
  for (const d of data.categoriasDato) {
    await prisma.catalogoCategoriaDato.upsert({ where: { nombre: d.nombre }, create: d, update: d });
  }
  for (const t of data.categoriasTitular) {
    await prisma.catalogoCategoriaTitular.upsert({ where: { nombre: t.nombre }, create: t, update: t });
  }
  for (const r of data.reglas) {
    await prisma.regla.upsert({ where: { clave: r.clave }, create: r, update: { valor: r.valor } });
  }

  return {
    finalidades: await prisma.catalogoFinalidad.count(),
    basesPorFinalidad: await prisma.catalogoFinalidadBase.count(),
    categoriasDato: await prisma.catalogoCategoriaDato.count(),
    categoriasTitular: await prisma.catalogoCategoriaTitular.count(),
    reglas: await prisma.regla.count(),
  };
}

if (require.main === module) {
  const prisma = new PrismaClient();
  importCatalogos(prisma)
    .then((c) => console.log("catálogos:", c))
    .finally(() => prisma.$disconnect());
}
