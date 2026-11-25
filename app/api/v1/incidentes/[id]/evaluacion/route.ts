import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { errorDominio, json, leerBodyOError } from "@/lib/api";
import { evaluarIncidente } from "@/modules/incidentes/service";

type Ctx = { params: Promise<{ id: string }> };

// HU-25: registra una evaluación de impacto; el incidente pasa a En mitigación.
export const POST = conPermiso<Ctx>("incidentes", "gestionar", async (req, sesion, { params }) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  try {
    return json(await evaluarIncidente(prisma, (await params).id, lectura.body, sesion.usuarioId), 201);
  } catch (e) {
    return errorDominio(e);
  }
});
