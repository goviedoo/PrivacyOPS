import { prisma } from "@/lib/prisma";
import { conSesion } from "@/lib/auth";
import { errorDominio, json } from "@/lib/api";
import { liberarSolicitud, tomarSolicitud } from "@/modules/arco/service";

type Ctx = { params: Promise<{ id: string }> };

// POST: el administrador toma la solicitud (activo = true). DELETE: la libera (sólo quien la tomó).
export const POST = conSesion<Ctx>(async (_req, sesion, { params }) => {
  try {
    return json(await tomarSolicitud(prisma, (await params).id, sesion.usuarioId));
  } catch (e) {
    return errorDominio(e);
  }
});

export const DELETE = conSesion<Ctx>(async (_req, sesion, { params }) => {
  try {
    return json(await liberarSolicitud(prisma, (await params).id, sesion.usuarioId));
  } catch (e) {
    return errorDominio(e);
  }
});
