import { prisma } from "@/lib/prisma";
import { conSesion } from "@/lib/auth";
import { errorDominio, json, leerBody } from "@/lib/api";
import { crearRat, listarRat } from "@/modules/rat/service";
import type { EstadoRevision } from "@/modules/rat/vigencia";
import { ESTADOS_REGISTRO, type EstadoRegistro } from "@/modules/rat/dominios";

const ESTADOS_REVISION: string[] = ["VIGENTE", "VENCIDA", "SIN_FECHA"] satisfies EstadoRevision[];

export const GET = conSesion(async (req) => {
  const sp = new URL(req.url).searchParams;
  const estadoRegistro = sp.get("estadoRegistro") ?? undefined;
  const estadoRevision = sp.get("estadoRevision") ?? undefined;
  const errors: Record<string, string> = {};
  if (estadoRegistro && !ESTADOS_REGISTRO.includes(estadoRegistro as EstadoRegistro)) errors.estadoRegistro = "Valor no válido";
  if (estadoRevision && !ESTADOS_REVISION.includes(estadoRevision)) errors.estadoRevision = "Valor no válido";
  if (Object.keys(errors).length) return json({ error: "Filtro no válido", errors }, 422);

  return json(await listarRat(prisma, { estadoRegistro: estadoRegistro as EstadoRegistro | undefined, estadoRevision: estadoRevision as EstadoRevision | undefined }));
});

export const POST = conSesion(async (req, sesion) => {
  const body = await leerBody(req);
  if (!body) return json({ error: "JSON inválido" }, 400);
  try {
    return json(await crearRat(prisma, body, sesion.usuarioId), 201);
  } catch (e) {
    return errorDominio(e);
  }
});
