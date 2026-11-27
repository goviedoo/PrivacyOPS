import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { errorDominio, errorValidacion, json, leerBodyOError } from "@/lib/api";
import { cambiarEstadoArco } from "@/modules/arco/service";

type Ctx = { params: Promise<{ id: string }> };

// PATCH: cambia el estado. Exige gestionar ARCO (HU-05); un operativo debe ser el responsable asignado (lo valida el servicio).
export const PATCH = conPermiso<Ctx>("arco", "gestionar", async (req, sesion, { params }) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  const body = lectura.body;
  if (typeof body.a !== "string") return errorValidacion({ a: "Obligatorio" });
  try {
    const s = await cambiarEstadoArco(
      prisma,
      (await params).id,
      body.a,
      typeof body.justificativo === "string" ? body.justificativo : null,
      sesion.usuarioId,
      // Estado que el cliente tenía en pantalla (opcional): si ya cambió, 409.
      typeof body.desde === "string" ? body.desde : null,
    );
    return json({ solicitud_arco_id: s.solicitud_arco_id, estado_arco_id: s.estado_arco_id, justificativo: s.justificativo });
  } catch (e) {
    return errorDominio(e);
  }
});
