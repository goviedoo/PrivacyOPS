import { prisma } from "@/lib/prisma";
import { conSesion } from "@/lib/auth";
import { json } from "@/lib/api";
import { cargarCatalogos } from "@/modules/rat/catalogos";

export const GET = conSesion(async () => json(await cargarCatalogos(prisma)));
