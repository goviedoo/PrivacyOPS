import { prisma } from "@/lib/prisma";
import { errorDominio, json, leerBody } from "@/lib/api";
import { crearSolicitudArco } from "@/modules/arco/service";

// HU-02: formulario público del titular. No requiere sesión (el titular no es administrador).
export async function POST(req: Request) {
  const body = await leerBody(req);
  if (!body) return json({ error: "JSON inválido" }, 400);
  try {
    return json(await crearSolicitudArco(prisma, body), 201);
  } catch (e) {
    return errorDominio(e);
  }
}
