import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { errorDominio, json, leerBodyOError } from "@/lib/api";
import { listarEvaluaciones, registrarEvaluacion } from "@/modules/riesgos/service";

type Ctx = { params: Promise<{ id: string }> };

// HU-21: histórico de evaluaciones de riesgo del RAT (la vigente primero) y registro de una nueva.
export const GET = conPermiso<Ctx>("riesgos", "consultar", async (_req, _s, { params }) => {
  try {
    return json(await listarEvaluaciones(prisma, (await params).id));
  } catch (e) {
    return errorDominio(e);
  }
});

export const POST = conPermiso<Ctx>("riesgos", "gestionar", async (req, sesion, { params }) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  try {
    return json(await registrarEvaluacion(prisma, (await params).id, lectura.body, sesion.usuarioId), 201);
  } catch (e) {
    return errorDominio(e);
  }
});
