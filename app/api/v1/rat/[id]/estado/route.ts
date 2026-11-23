import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { errorDominio, errorValidacion, json, leerBodyOError } from "@/lib/api";
import { cambiarEstado } from "@/modules/rat/service";
import type { EstadoRegistro } from "@/modules/rat/dominios";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = conPermiso<Ctx>("rat", "gestionar", async (req, sesion, { params }) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  const body = lectura.body;
  if (typeof body.a !== "string") return errorValidacion({ a: "Obligatorio" });
  try {
    const rat = await cambiarEstado(
      prisma,
      (await params).id,
      { a: body.a as EstadoRegistro, motivo: typeof body.motivo === "string" ? body.motivo : null },
      sesion.usuarioId,
    );
    return json(rat);
  } catch (e) {
    return errorDominio(e);
  }
});
