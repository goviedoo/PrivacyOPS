import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { errorDominio, errorValidacion, json, leerBodyOError } from "@/lib/api";
import { crearRat, listarRat } from "@/modules/rat/service";
import type { EstadoRevision } from "@/modules/rat/vigencia";
import { ESTADOS_REGISTRO, type EstadoRegistro } from "@/modules/rat/dominios";

const ESTADOS_REVISION: string[] = ["VIGENTE", "VENCIDA", "SIN_FECHA"] satisfies EstadoRevision[];

export const GET = conPermiso("rat", "gestionar", async (req) => {
  const sp = new URL(req.url).searchParams;
  const estadoRegistro = sp.get("estadoRegistro") ?? undefined;
  const estadoRevision = sp.get("estadoRevision") ?? undefined;
  const errors: Record<string, string> = {};
  if (estadoRegistro && !ESTADOS_REGISTRO.includes(estadoRegistro as EstadoRegistro)) errors.estadoRegistro = "Valor no válido";
  if (estadoRevision && !ESTADOS_REVISION.includes(estadoRevision)) errors.estadoRevision = "Valor no válido";
  if (Object.keys(errors).length) return json({ error: "Filtro no válido", errors }, 422);

  return json(await listarRat(prisma, { estadoRegistro: estadoRegistro as EstadoRegistro | undefined, estadoRevision: estadoRevision as EstadoRevision | undefined }));
});

export const POST = conPermiso("rat", "gestionar", async (req, sesion) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  const body = lectura.body;
  try {
    return json(await crearRat(prisma, body, sesion.usuarioId), 201);
  } catch (e) {
    return errorDominio(e);
  }
});
