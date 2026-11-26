import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { errorDominio, errorValidacion, json, leerBodyOError } from "@/lib/api";
import { cambiarEstadoIncidente } from "@/modules/incidentes/service";

type Ctx = { params: Promise<{ id: string }> };

// Body { a, motivo?, verificado? }: iniciar evaluación (a=EN_EVALUACION), cerrar (a=CERRADO, motivo=resumen de
// seguimiento, verificado=true) o reabrir (a=EN_EVALUACION desde Cerrado, motivo=justificación).
export const PATCH = conPermiso<Ctx>("incidentes", "gestionar", async (req, sesion, { params }) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  const body = lectura.body;
  if (typeof body.a !== "string") return errorValidacion({ a: "Obligatorio" });
  try {
    const inc = await cambiarEstadoIncidente(
      prisma,
      (await params).id,
      { a: body.a, motivo: typeof body.motivo === "string" ? body.motivo : null, verificado: body.verificado },
      sesion.usuarioId,
    );
    return json(inc);
  } catch (e) {
    return errorDominio(e);
  }
});
