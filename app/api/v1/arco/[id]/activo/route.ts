import { prisma } from "@/lib/prisma";
import { errorDominio, json } from "@/lib/api";
import { liberarSolicitud, tomarSolicitud } from "@/modules/arco/service";
import { conPermiso } from "@/modules/usuarios/permisos";

type Ctx = { params: Promise<{ id: string }> };

// GET: estado de gestión de la solicitud (quién la tiene y en qué estado está). Lo consulta el detalle cada pocos
// segundos para ocultar "Tomar solicitud" apenas otro la toma, y para ver si cambió el responsable. Solo estos campos:
// no expone a quién pertenece la toma.
export const GET = conPermiso<Ctx>("arco", "consultar", async (_req, sesion, { params }) => {
  const s = await prisma.solicitud_arco.findUnique({
    where: { solicitud_arco_id: (await params).id },
    select: { activo: true, usuario_activo_id: true, estado_arco_id: true, responsable_id: true },
  });
  if (!s) return json({ error: "Solicitud no encontrada" }, 404);
  return json({
    activo: s.activo,
    tomadaPorMi: s.activo && s.usuario_activo_id === sesion.usuarioId,
    estado_arco_id: s.estado_arco_id,
    responsable_id: s.responsable_id,
  });
});

// Tomar y liberar exigen gestionar ARCO (OPERATIVO, SUPERADMIN y DPO, HU-05). AUDITOR solo consulta.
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
