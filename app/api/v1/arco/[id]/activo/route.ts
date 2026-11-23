import { prisma } from "@/lib/prisma";
import { errorDominio, json } from "@/lib/api";
import { liberarSolicitud, tomarSolicitud } from "@/modules/arco/service";
import { conPermiso } from "@/modules/usuarios/permisos";

type Ctx = { params: Promise<{ id: string }> };

// Tomar y liberar exigen gestionar ARCO (OPERATIVO y SUPERADMIN, HU-05). AUDITOR solo consulta.
// POST: el administrador toma la solicitud (activo = true). DELETE: la libera (sólo quien la tomó).
export const POST = conPermiso<Ctx>("arco", "gestionar", async (_req, sesion, { params }) => {
  try {
    return json(await tomarSolicitud(prisma, (await params).id, sesion.usuarioId));
  } catch (e) {
    return errorDominio(e);
  }
});

export const DELETE = conPermiso<Ctx>("arco", "gestionar", async (_req, sesion, { params }) => {
  try {
    return json(await liberarSolicitud(prisma, (await params).id, sesion.usuarioId));
  } catch (e) {
    return errorDominio(e);
  }
});
