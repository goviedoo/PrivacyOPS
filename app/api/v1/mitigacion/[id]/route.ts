import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { errorDominio, json, leerBodyOError } from "@/lib/api";
import { actualizarAccion } from "@/modules/riesgos/service";

type Ctx = { params: Promise<{ id: string }> };

// HU-22: cambio de estado y/o responsable de una acción de mitigación (auditado con anterior/nuevo).
export const PATCH = conPermiso<Ctx>("riesgos", "gestionar", async (req, sesion, { params }) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  try {
    return json(await actualizarAccion(prisma, (await params).id, lectura.body, sesion.usuarioId));
  } catch (e) {
    return errorDominio(e);
  }
});
