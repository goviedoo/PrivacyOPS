import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { errorDominio, errorValidacion, json, leerBodyOError } from "@/lib/api";
import { crearAccion, listarAcciones } from "@/modules/riesgos/service";

// HU-22: plan de mitigación de un RAT (?rat=RAT-001) y alta de acciones (body con tratamiento_id).
export const GET = conPermiso("riesgos", "consultar", async (req) => {
  const rat = new URL(req.url).searchParams.get("rat");
  if (!rat) return errorValidacion({ rat: "Obligatorio" });
  try {
    return json(await listarAcciones(prisma, rat));
  } catch (e) {
    return errorDominio(e);
  }
});

export const POST = conPermiso("riesgos", "gestionar", async (req, sesion) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  try {
    return json(await crearAccion(prisma, lectura.body.tratamiento_id, lectura.body, sesion.usuarioId), 201);
  } catch (e) {
    return errorDominio(e);
  }
});
