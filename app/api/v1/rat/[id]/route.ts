import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { errorDominio, errorValidacion, json, leerBodyOError } from "@/lib/api";
import { actualizarRat, obtenerRat } from "@/modules/rat/service";

type Ctx = { params: Promise<{ id: string }> };

export const GET = conPermiso<Ctx>("rat", "gestionar", async (_req, _s, { params }) => {
  const rat = await obtenerRat(prisma, (await params).id);
  return rat ? json(rat) : json({ error: "RAT no existe" }, 404);
});

export const PUT = conPermiso<Ctx>("rat", "gestionar", async (req, sesion, { params }) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  const body = lectura.body;
  try {
    return json(await actualizarRat(prisma, (await params).id, body, sesion.usuarioId));
  } catch (e) {
    return errorDominio(e);
  }
});
