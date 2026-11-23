import { prisma } from "@/lib/prisma";
import { conSesion } from "@/lib/auth";
import { errorDominio, json, leerBodyAcotado } from "@/lib/api";
import { cambiarEstadoArco } from "@/modules/arco/service";

type Ctx = { params: Promise<{ id: string }> };

// PATCH: cambia el estado de la solicitud. Sólo OPERATIVO y sólo quien la tiene tomada.
export const PATCH = conSesion<Ctx>(async (req, sesion, { params }) => {
  if (sesion.rol !== "OPERATIVO") return json({ error: "Sin permiso para gestionar solicitudes ARCO" }, 403);
  const lectura = await leerBodyAcotado(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  const body = lectura.body;
  if (!body) return json({ error: "JSON inválido" }, 400);
  if (typeof body.a !== "string") return json({ error: "Datos no válidos", errors: { a: "Obligatorio" } }, 422);
  try {
    const s = await cambiarEstadoArco(
      prisma,
      (await params).id,
      body.a,
      typeof body.justificativo === "string" ? body.justificativo : null,
      sesion.usuarioId,
    );
    return json({ solicitud_arco_id: s.solicitud_arco_id, estado_arco_id: s.estado_arco_id, justificativo: s.justificativo });
  } catch (e) {
    return errorDominio(e);
  }
});
