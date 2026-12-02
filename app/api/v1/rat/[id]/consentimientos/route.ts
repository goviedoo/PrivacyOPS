import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { errorDominio, json, leerBodyOError } from "@/lib/api";
import { invitarTitular } from "@/modules/consentimiento/service";

type Ctx = { params: Promise<{ id: string }> };

// POST: invita a un titular a consentir este RAT (base de consentimiento). Body: { rut, nombre_completo, correo_titular }
export const POST = conPermiso<Ctx>("rat", "gestionar", async (req, sesion, { params }) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  try {
    return json(await invitarTitular(prisma, (await params).id, lectura.body, sesion.usuarioId), 201);
  } catch (e) {
    return errorDominio(e);
  }
});
