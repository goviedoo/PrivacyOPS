import { prisma } from "@/lib/prisma";
import { conSesion } from "@/lib/auth";
import { errorDominio, json, leerBody } from "@/lib/api";
import { actualizarRat, obtenerRat } from "@/modules/rat/service";

type Ctx = { params: Promise<{ id: string }> };

export const GET = conSesion<Ctx>(async (_req, _s, { params }) => {
  const rat = await obtenerRat(prisma, (await params).id);
  return rat ? json(rat) : json({ error: "RAT no existe" }, 404);
});

export const PUT = conSesion<Ctx>(async (req, sesion, { params }) => {
  const body = await leerBody(req);
  if (!body) return json({ error: "JSON inválido" }, 400);
  try {
    return json(await actualizarRat(prisma, (await params).id, body, sesion.usuarioId));
  } catch (e) {
    return errorDominio(e);
  }
});
