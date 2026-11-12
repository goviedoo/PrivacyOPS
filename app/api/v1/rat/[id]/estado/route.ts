import { prisma } from "@/lib/prisma";
import { conSesion } from "@/lib/auth";
import { errorDominio, json, leerBody } from "@/lib/api";
import { cambiarEstado } from "@/modules/rat/service";
import type { EstadoRegistro } from "@/modules/rat/dominios";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = conSesion<Ctx>(async (req, sesion, { params }) => {
  const body = await leerBody(req);
  if (!body) return json({ error: "JSON inválido" }, 400);
  if (typeof body.a !== "string") return json({ error: "Datos no válidos", errors: { a: "Obligatorio" } }, 422);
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
