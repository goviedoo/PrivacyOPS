import { prisma } from "@/lib/prisma";
import { conSesion, type Sesion } from "@/lib/auth";
import { errorDominio, json } from "@/lib/api";
import { liberarSolicitud, tomarSolicitud } from "@/modules/arco/service";

type Ctx = { params: Promise<{ id: string }> };

// Sólo el rol OPERATIVO toma y libera solicitudes; AUDITOR puede consultarlas (lista y detalle).
const esOperativo = (s: Sesion) => s.rol === "OPERATIVO";
const prohibido = () => json({ error: "Sin permiso para gestionar solicitudes ARCO" }, 403);

// POST: el administrador toma la solicitud (activo = true). DELETE: la libera (sólo quien la tomó).
export const POST = conSesion<Ctx>(async (_req, sesion, { params }) => {
  if (!esOperativo(sesion)) return prohibido();
  try {
    return json(await tomarSolicitud(prisma, (await params).id, sesion.usuarioId));
  } catch (e) {
    return errorDominio(e);
  }
});

export const DELETE = conSesion<Ctx>(async (_req, sesion, { params }) => {
  if (!esOperativo(sesion)) return prohibido();
  try {
    return json(await liberarSolicitud(prisma, (await params).id, sesion.usuarioId));
  } catch (e) {
    return errorDominio(e);
  }
});
