import { prisma } from "@/lib/prisma";
import { errorDominio, errorValidacion, json, leerBodyOError } from "@/lib/api";
import { conPermiso } from "@/modules/usuarios/permisos";
import { asignarResponsable } from "@/modules/arco/service";

type Ctx = { params: Promise<{ id: string }> };

// PATCH: asigna el operativo responsable (o lo quita con null). Exige gestionar ARCO y, en el servicio, ser DPO o SUPERADMIN.
export const PATCH = conPermiso<Ctx>("arco", "gestionar", async (req, sesion, { params }) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  const responsableId = lectura.body.responsable_id;
  if (responsableId !== null && typeof responsableId !== "string") {
    return errorValidacion({ responsable_id: "Debe ser un identificador de usuario o null" });
  }
  try {
    return json(await asignarResponsable(prisma, (await params).id, responsableId, sesion));
  } catch (e) {
    return errorDominio(e);
  }
});
