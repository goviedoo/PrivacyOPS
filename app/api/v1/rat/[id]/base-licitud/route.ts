import { prisma } from "@/lib/prisma";
import { conSesion } from "@/lib/auth";
import { errorDominio, json, leerBody } from "@/lib/api";
import { confirmarBase, reabrirBase } from "@/modules/rat/service";

type Ctx = { params: Promise<{ id: string }> };

// POST: confirma la base (una de las sugeridas) y guarda la prueba que exige. Body: { base, licitud: {...} }
export const POST = conSesion<Ctx>(async (req, sesion, { params }) => {
  const body = await leerBody(req);
  if (!body) return json({ error: "JSON inválido" }, 400);
  const licitud = body.licitud && typeof body.licitud === "object" && !Array.isArray(body.licitud) ? (body.licitud as Record<string, unknown>) : {};
  try {
    return json(await confirmarBase(prisma, (await params).id, { base: body.base, licitud }, sesion.usuarioId));
  } catch (e) {
    return errorDominio(e);
  }
});

// DELETE: reabre la base (vuelve a SUGERIDO y borra la prueba asociada).
export const DELETE = conSesion<Ctx>(async (_req, sesion, { params }) => {
  try {
    return json(await reabrirBase(prisma, (await params).id, sesion.usuarioId));
  } catch (e) {
    return errorDominio(e);
  }
});
