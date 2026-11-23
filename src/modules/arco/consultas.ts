import type { PrismaClient } from "@prisma/client";
import { plazoVencidoSolicitud } from "./plazo";

type Db = PrismaClient;

// Lista de administración: sin datos personales del titular (minimización); el detalle sí los muestra.
export async function listarSolicitudesArco(db: Db, ahora: Date = new Date()) {
  const filas = await db.solicitud_arco.findMany({
    orderBy: { fecha_hora_creacion: "asc" },
    select: {
      solicitud_arco_id: true,
      numero_caso: true,
      soli_tipo: true,
      estado_arco_id: true,
      fecha_hora_creacion: true,
      fecha_hora_limite: true,
      activo: true,
      usuario_activo_id: true,
    },
  });
  return filas.map((s) => ({ ...s, plazo_vencido: plazoVencidoSolicitud(s, ahora) }));
}

// Detalle: datos del titular y de la solicitud. Null si no existe.
// paso_revision_hecho: la solicitud pasó alguna vez por EN_PROCESO. El historial no guarda el estado, así que
// se lee de la auditoría, donde cada cambio de estado queda como "ESTADO <id> <de> -> <a>[: motivo]".
export async function obtenerSolicitudArco(db: Db, id: string, ahora: Date = new Date()) {
  const s = await db.solicitud_arco.findUnique({
    where: { solicitud_arco_id: id },
    include: { titulares: { select: { rut: true, nombre_completo: true, correo_titular: true } } },
  });
  if (!s) return null;
  const cambios = await db.auditoria.findMany({
    where: { accion: { startsWith: `ESTADO ${id} ` } },
    select: { accion: true },
  });
  const paso_revision_hecho = cambios.some((c) => {
    const cabecera = c.accion.split(":")[0];
    return cabecera.endsWith(" -> EN_PROCESO");
  });
  return { ...s, plazo_vencido: plazoVencidoSolicitud(s, ahora), paso_revision_hecho };
}
